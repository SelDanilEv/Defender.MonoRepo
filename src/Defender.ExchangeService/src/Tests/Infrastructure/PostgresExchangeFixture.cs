using System.Diagnostics;
using Npgsql;

namespace Defender.ExchangeService.Tests.Infrastructure;

[CollectionDefinition("Exchange PostgreSQL", DisableParallelization = true)]
public sealed class ExchangePostgresCollection : ICollectionFixture<PostgresExchangeFixture>
{
}

public sealed class PostgresExchangeFixture : IAsyncLifetime
{
    private readonly string containerName = $"exchange-postgres-{Guid.NewGuid():N}";
    private string? containerId;

    public string ConnectionString { get; private set; } = string.Empty;
    public NpgsqlDataSource DataSource { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        try
        {
            var jobContainerId = FindJobContainerId();
            var networkArguments = jobContainerId is null
                ? new[] { "--publish", "127.0.0.1::5432" }
                : new[] { "--network", $"container:{jobContainerId}" };
            containerId = (await RunDockerAsync(
            [
                "run", "--detach", "--rm", "--name", containerName,
                "--label", "com.defender.test=exchange-postgres",
                .. networkArguments,
                "--tmpfs", "/var/lib/postgresql/data:rw,size=268435456",
                "--env", "POSTGRES_DB=exchange_tests",
                "--env", "POSTGRES_USER=exchange_test",
                "--env", "POSTGRES_PASSWORD=exchange_test",
                "postgres:16-alpine"
            ])).Trim();
            var port = jobContainerId is null
                ? (await RunDockerAsync(["port", containerId, "5432/tcp"])).Trim().Split(':').Last()
                : "5432";
            ConnectionString = new NpgsqlConnectionStringBuilder
            {
                Host = "127.0.0.1",
                Port = int.Parse(port),
                Username = "exchange_test",
                Password = "exchange_test",
                Database = "exchange_tests",
                Timeout = 2,
                CommandTimeout = 10,
                Pooling = true,
                MaxPoolSize = 8,
                ApplicationName = "exchange-integration-tests"
            }.ConnectionString;
            DataSource = new NpgsqlDataSourceBuilder(ConnectionString).Build();
            await WaitUntilReadyAsync();
        }
        catch
        {
            await RemoveContainerAsync();
            throw;
        }
    }

    public async Task DisposeAsync()
    {
        if (DataSource is not null) await DataSource.DisposeAsync();
        await RemoveContainerAsync();
    }

    public async Task ResetDatabaseAsync()
    {
        await using var connection = await DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(
            "DELETE FROM exchange.transfers; DELETE FROM exchange.accepted_hourly_usage; UPDATE exchange.reservation_counters SET reserved_codes = 0, reserved_bytes = 0 WHERE singleton = TRUE;",
            connection);
        await command.ExecuteNonQueryAsync();
    }

    public async Task ResetSchemaAsync()
    {
        await using var connection = await DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand("DROP SCHEMA IF EXISTS exchange CASCADE;", connection);
        await command.ExecuteNonQueryAsync();
    }

    private async Task WaitUntilReadyAsync()
    {
        for (var attempt = 0; attempt < 60; attempt++)
        {
            try
            {
                await using var connection = await DataSource.OpenConnectionAsync();
                await using var command = new NpgsqlCommand("SHOW server_version;", connection);
                var version = (string)(await command.ExecuteScalarAsync())!;
                if (!version.StartsWith("16.", StringComparison.Ordinal))
                    throw new InvalidOperationException($"Expected PostgreSQL 16, found {version}.");
                return;
            }
            catch (NpgsqlException) when (attempt < 59)
            {
                await Task.Delay(TimeSpan.FromMilliseconds(500));
            }
        }

        throw new TimeoutException("PostgreSQL 16 test container did not become ready.");
    }

    private async Task RemoveContainerAsync()
    {
        if (string.IsNullOrWhiteSpace(containerId)) return;
        var listed = await RunDockerAsync(["ps", "--all", "--quiet", "--no-trunc", "--filter", $"id={containerId}"]);
        if (!string.IsNullOrWhiteSpace(listed)) await RunDockerAsync(["rm", "--force", containerId]);
        containerId = null;
    }

    private static string? FindJobContainerId()
    {
        if (!File.Exists("/.dockerenv") || !File.Exists("/proc/self/mountinfo")) return null;
        const string marker = "/containers/";
        return File.ReadLines("/proc/self/mountinfo")
            .Where(line => line.Contains("/hostname ", StringComparison.Ordinal) && line.Contains(marker, StringComparison.Ordinal))
            .Select(line => line[(line.IndexOf(marker, StringComparison.Ordinal) + marker.Length)..].Split('/')[0])
            .FirstOrDefault(id => id.Length == 64);
    }

    private static async Task<string> RunDockerAsync(IReadOnlyList<string> arguments)
    {
        var startInfo = new ProcessStartInfo("docker")
        {
            CreateNoWindow = true,
            RedirectStandardError = true,
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        foreach (var argument in arguments) startInfo.ArgumentList.Add(argument);
        using var process = new Process { StartInfo = startInfo };
        if (!process.Start()) throw new InvalidOperationException("Could not start Docker CLI.");
        var outputTask = process.StandardOutput.ReadToEndAsync();
        var errorTask = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        try
        {
            await process.WaitForExitAsync(timeout.Token);
        }
        catch (OperationCanceledException)
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
            throw;
        }

        var output = await outputTask;
        var error = await errorTask;
        if (process.ExitCode != 0) throw new InvalidOperationException($"Docker CLI failed for '{arguments[0]}': {error.Trim()}");
        return output.Trim();
    }
}
