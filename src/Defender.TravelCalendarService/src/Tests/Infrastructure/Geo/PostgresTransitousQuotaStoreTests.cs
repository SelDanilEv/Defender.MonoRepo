using System.Diagnostics;
using Defender.DistributedCache.Configuration.Options;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Defender.TravelCalendarService.Tests.Infrastructure.Clients;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using Npgsql;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Geo;

public sealed class PostgresTransitousQuotaStoreTests(PostgresTransitousQuotaFixture fixture) : IClassFixture<PostgresTransitousQuotaFixture>
{
    private static readonly GeoPointDto Start = new(52.2297, 21.0122);
    private static readonly GeoPointDto End = new(50.0647, 19.945);

    [Fact]
    public void AddTransitousQuota_WhenCalled_RegistersOneSingletonStore()
    {
        var services = new ServiceCollection();
        services.Configure<DistributedCacheOptions>(options => options.ConnectionString = fixture.ConnectionString);
        services.AddLogging();
        services.AddTransitousQuota();

        using var provider = services.BuildServiceProvider();
        var first = provider.GetRequiredService<ITransitousQuotaStore>();
        var second = provider.GetRequiredService<ITransitousQuotaStore>();

        Assert.IsType<PostgresTransitousQuotaStore>(first);
        Assert.Same(first, second);
    }

    [Fact]
    public void AddGeoServices_WhenConfigured_ResolvesPostgresQuotaStoreWithSharedConnection()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                [$"{nameof(DistributedCacheOptions)}:{nameof(DistributedCacheOptions.ConnectionString)}"] = fixture.ConnectionString
            })
            .Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddGeoServices(configuration);

        using var provider = services.BuildServiceProvider();
        var store = provider.GetRequiredService<ITransitousQuotaStore>();
        var options = provider.GetRequiredService<IOptions<DistributedCacheOptions>>();
        var routeService = provider.GetRequiredService<GeoRouteService>();

        Assert.IsType<PostgresTransitousQuotaStore>(store);
        Assert.IsType<GeoRouteService>(routeService);
        Assert.Equal(fixture.ConnectionString, options.Value.ConnectionString);
    }

    [Fact]
    public async Task RouteAsync_WhenIndependentInstancesRaceForLastSlot_OnlyOneCallsTransitous()
    {
        await fixture.ResetAsync();
        var firstClient = SuccessfulClient();
        var secondClient = SuccessfulClient();
        var firstProvider = CreateProvider(firstClient.Object, CreateStore(), 1);
        var secondProvider = CreateProvider(secondClient.Object, CreateStore(), 1);

        var responses = await Task.WhenAll(
            firstProvider.RouteAsync([Start, End], null, CancellationToken.None),
            secondProvider.RouteAsync([Start, End], null, CancellationToken.None));

        Assert.Single(responses, response => response.RouteSource == RouteSource.Transitous);
        Assert.Single(responses, response => response.RouteSource == RouteSource.Straight);
        Assert.Equal(1, firstClient.Invocations.Count + secondClient.Invocations.Count);
    }

    [Fact]
    public async Task TryReserveAsync_WhenStoreInstanceRestarts_PreservesReservation()
    {
        await fixture.ResetAsync();
        var firstProcessStore = CreateStore();
        var restartedProcessStore = CreateStore();

        Assert.Equal(TransitousQuotaReservationResult.Reserved, await firstProcessStore.TryReserveAsync(1, CancellationToken.None));
        Assert.Equal(TransitousQuotaReservationResult.Exhausted, await restartedProcessStore.TryReserveAsync(1, CancellationToken.None));
    }

    [Fact]
    public async Task TryReserveAsync_WhenReservationCrossesUtcMidnight_UsesRollingWindow()
    {
        await fixture.ResetAsync();
        await InitializeSchemaAsync();
        await ExecuteSqlAsync("SET TIME ZONE 'UTC'; INSERT INTO public.geo_transitous_quota_reservations (reserved_at) VALUES (date_trunc('day', clock_timestamp()) - INTERVAL '1 second');");

        var stillInsideWindow = await CreateStore().TryReserveAsync(1, CancellationToken.None);

        Assert.Equal(TransitousQuotaReservationResult.Exhausted, stillInsideWindow);
        await ExecuteSqlAsync("UPDATE public.geo_transitous_quota_reservations SET reserved_at = clock_timestamp() - INTERVAL '24 hours' - INTERVAL '1 second';");

        var outsideWindow = await CreateStore().TryReserveAsync(1, CancellationToken.None);

        Assert.Equal(TransitousQuotaReservationResult.Reserved, outsideWindow);
    }

    [Fact]
    public async Task TryReserveAsync_WhenConfiguredLimitExceedsPolicy_CapsAt720()
    {
        await fixture.ResetAsync();
        await InitializeSchemaAsync();
        await ExecuteSqlAsync("INSERT INTO public.geo_transitous_quota_reservations (reserved_at) SELECT clock_timestamp() FROM generate_series(1, 720);");

        var result = await CreateStore().TryReserveAsync(1000, CancellationToken.None);

        Assert.Equal(TransitousQuotaReservationResult.Exhausted, result);
    }

    [Fact]
    public async Task RouteAsync_WhenReservationIsCanceled_DoesNotCallTransitous()
    {
        await fixture.ResetAsync();
        var client = SuccessfulClient();
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => CreateProvider(client.Object, CreateStore(), 1)
            .RouteAsync([Start, End], null, cancellation.Token));

        Assert.Empty(client.Invocations);
    }

    [Fact]
    public async Task RouteAsync_WhenQuotaDatabaseIsUnavailable_FailsClosedToStraight()
    {
        var client = SuccessfulClient();
        var unavailableOptions = Microsoft.Extensions.Options.Options.Create(new DistributedCacheOptions
        {
            ConnectionString = "Host=127.0.0.1;Port=1;Username=test;Password=test;Database=test;Timeout=1;Pooling=false"
        });
        var store = new PostgresTransitousQuotaStore(unavailableOptions, NullLogger<PostgresTransitousQuotaStore>.Instance);

        var response = await CreateProvider(client.Object, store, 1).RouteAsync([Start, End], null, CancellationToken.None);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.Equal(TransitousRouteProvider.UnavailableNotice, response.Notice);
        Assert.Empty(client.Invocations);
    }

    [Fact]
    public async Task RouteAsync_WhenTransitousCallFails_DoesNotRefundReservation()
    {
        await fixture.ResetAsync();
        var failingClient = new Mock<ITransitousClient>();
        failingClient.Setup(client => client.PlanAsync(It.IsAny<GeoPointDto>(), It.IsAny<GeoPointDto>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new GeoProviderException("upstream failure"));
        var response = await CreateProvider(failingClient.Object, CreateStore(), 1).RouteAsync([Start, End], null, CancellationToken.None);
        var nextClient = SuccessfulClient();
        var nextResponse = await CreateProvider(nextClient.Object, CreateStore(), 1).RouteAsync([Start, End], null, CancellationToken.None);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.Equal(TransitousRouteProvider.UnavailableNotice, response.Notice);
        Assert.Equal(RouteSource.Straight, nextResponse.RouteSource);
        Assert.Equal(TransitousRouteProvider.BudgetExhaustedNotice, nextResponse.Notice);
        Assert.Empty(nextClient.Invocations);
    }

    private PostgresTransitousQuotaStore CreateStore() => new(
        Microsoft.Extensions.Options.Options.Create(new DistributedCacheOptions { ConnectionString = fixture.ConnectionString }),
        NullLogger<PostgresTransitousQuotaStore>.Instance);

    private static TransitousRouteProvider CreateProvider(ITransitousClient client, ITransitousQuotaStore store, int limit) => new(
        client,
        store,
        GeoTestSupport.Wrap(GeoTestSupport.Options(options =>
        {
            options.TransitousEnabled = true;
            options.TransitousDailyBudget = limit;
        })),
        new FakeGeoClock());

    private static Mock<ITransitousClient> SuccessfulClient()
    {
        var client = new Mock<ITransitousClient>();
        client.Setup(mock => mock.PlanAsync(It.IsAny<GeoPointDto>(), It.IsAny<GeoPointDto>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RoutedPath(1000, 600, [Start, End]));
        return client;
    }

    private async Task ExecuteSqlAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(fixture.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    private async Task InitializeSchemaAsync()
    {
        Assert.Equal(TransitousQuotaReservationResult.Reserved, await CreateStore().TryReserveAsync(1, CancellationToken.None));
        await ExecuteSqlAsync("DELETE FROM public.geo_transitous_quota_reservations;");
    }
}

public sealed class PostgresTransitousQuotaFixture : IAsyncLifetime
{
    private readonly string containerName = $"defender-travel-transitous-quota-{Guid.NewGuid():N}";
    private string? containerId;

    public string ConnectionString { get; private set; } = string.Empty;

    public async Task InitializeAsync()
    {
        try
        {
            var jobContainerId = FindJobContainerId();
            var networkArguments = jobContainerId is null
                ? new[] { "--publish", "127.0.0.1::5432" }
                // CI jobs run in a container and cannot reach ports published on the Docker host.
                : new[] { "--network", $"container:{jobContainerId}" };
            containerId = (await RunDockerAsync(
            [
                "run", "--detach", "--rm", "--name", containerName,
                "--label", "com.defender.test=travel-transitous-quota",
                .. networkArguments,
                "--tmpfs", "/var/lib/postgresql/data:rw,size=268435456",
                "--env", "POSTGRES_DB=transitous_quota_tests",
                "--env", "POSTGRES_USER=quota_test",
                "--env", "POSTGRES_PASSWORD=quota_test",
                "postgres:16-alpine"
            ])).Trim();
            var port = jobContainerId is null
                ? (await RunDockerAsync(["port", containerId, "5432/tcp"])).Trim().Split(':').Last()
                : "5432";
            ConnectionString = $"Host=127.0.0.1;Port={port};Username=quota_test;Password=quota_test;Database=transitous_quota_tests;Timeout=2;Pooling=false";
            await WaitUntilReadyAsync();
        }
        catch
        {
            await RemoveContainerAsync();
            throw;
        }
    }

    public async Task DisposeAsync() => await RemoveContainerAsync();

    private static string? FindJobContainerId()
    {
        if (!File.Exists("/.dockerenv") || !File.Exists("/proc/self/mountinfo")) return null;
        const string marker = "/containers/";
        return File.ReadLines("/proc/self/mountinfo")
            .Where(line => line.Contains("/hostname ", StringComparison.Ordinal) && line.Contains(marker, StringComparison.Ordinal))
            .Select(line => line[(line.IndexOf(marker, StringComparison.Ordinal) + marker.Length)..].Split('/')[0])
            .FirstOrDefault(id => id.Length == 64);
    }

    public async Task ResetAsync()
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand("DROP TABLE IF EXISTS public.geo_transitous_quota_reservations; DROP TABLE IF EXISTS public.geo_transitous_quota_guard;", connection);
        await command.ExecuteNonQueryAsync();
    }

    private async Task WaitUntilReadyAsync()
    {
        for (var attempt = 0; attempt < 60; attempt++)
        {
            try
            {
                await using var connection = new NpgsqlConnection(ConnectionString);
                await connection.OpenAsync();
                await using var command = new NpgsqlCommand("SHOW server_version;", connection);
                var version = (string)(await command.ExecuteScalarAsync())!;
                if (!version.StartsWith("16.", StringComparison.Ordinal)) throw new InvalidOperationException($"Expected PostgreSQL 16, found {version}.");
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
