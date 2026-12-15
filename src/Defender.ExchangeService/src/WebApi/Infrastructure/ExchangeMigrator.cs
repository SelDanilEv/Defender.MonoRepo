using System.Security.Cryptography;
using System.Text;
using Npgsql;

namespace Defender.ExchangeService.Infrastructure;

public static class ExchangeMigrator
{
    private const long MigrationLockKey = 6_482_760_315_300_042_117;
    private static readonly Migration[] Migrations =
    [
        Migration.Load(1, "Defender.ExchangeService.Infrastructure.Migrations.001_initial.sql"),
        Migration.Load(2, "Defender.ExchangeService.Infrastructure.Migrations.002_larger_payloads_longer_ttl.sql"),
        Migration.Load(3, "Defender.ExchangeService.Infrastructure.Migrations.003_drop_legacy_ttl_check.sql"),
    ];

    internal static string CurrentChecksum => Migrations[0].Checksum;

    public static async Task MigrateAsync(
        NpgsqlDataSource dataSource,
        string? runtimeRole,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(dataSource);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var lockCommand = new NpgsqlCommand("SELECT pg_advisory_xact_lock(@lock_key);", connection, transaction))
        {
            lockCommand.Parameters.AddWithValue("lock_key", MigrationLockKey);
            await lockCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var ledgerCommand = new NpgsqlCommand(
            "CREATE SCHEMA IF NOT EXISTS exchange; CREATE TABLE IF NOT EXISTS exchange.schema_migrations (version integer PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT clock_timestamp());",
            connection,
            transaction))
        {
            await ledgerCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        var applied = await ReadAppliedMigrationsAsync(connection, transaction, cancellationToken);
        var knownVersions = Migrations.Select(migration => migration.Version).ToHashSet();
        if (applied.Keys.Any(version => !knownVersions.Contains(version)))
            throw new InvalidOperationException("Exchange database contains an unsupported migration version.");

        foreach (var migration in Migrations)
        {
            if (applied.TryGetValue(migration.Version, out var checksum))
            {
                if (!StringComparer.Ordinal.Equals(checksum, migration.Checksum))
                    throw new InvalidOperationException($"Exchange migration {migration.Version} checksum does not match the current migration.");
                continue;
            }

            await using var migrationCommand = new NpgsqlCommand(migration.Sql, connection, transaction);
            await migrationCommand.ExecuteNonQueryAsync(cancellationToken);
            await using var recordCommand = new NpgsqlCommand(
                "INSERT INTO exchange.schema_migrations (version, checksum) VALUES (@version, @checksum);",
                connection,
                transaction);
            recordCommand.Parameters.AddWithValue("version", migration.Version);
            recordCommand.Parameters.AddWithValue("checksum", migration.Checksum);
            await recordCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        if (!string.IsNullOrWhiteSpace(runtimeRole))
            await ApplyRuntimeGrantsAsync(connection, transaction, runtimeRole, cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }

    private static async Task<Dictionary<int, string>> ReadAppliedMigrationsAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        var applied = new Dictionary<int, string>();
        await using var command = new NpgsqlCommand(
            "SELECT version, checksum FROM exchange.schema_migrations ORDER BY version;",
            connection,
            transaction);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
            applied.Add(reader.GetInt32(0), reader.GetString(1));
        return applied;
    }

    private static async Task ApplyRuntimeGrantsAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        string runtimeRole,
        CancellationToken cancellationToken)
    {
        await using (var roleCommand = new NpgsqlCommand("SELECT set_config('exchange.runtime_role', @runtime_role, TRUE);", connection, transaction))
        {
            roleCommand.Parameters.AddWithValue("runtime_role", runtimeRole);
            await roleCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using var grantCommand = new NpgsqlCommand(
            "DO $grant$ DECLARE target_role text := current_setting('exchange.runtime_role', TRUE); BEGIN IF target_role IS NULL OR target_role = '' THEN RETURN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = target_role) THEN RAISE EXCEPTION 'Configured Exchange runtime role % does not exist', target_role USING ERRCODE = '42704'; END IF; EXECUTE format('GRANT USAGE ON SCHEMA exchange TO %I', target_role); EXECUTE format('GRANT SELECT ON TABLE exchange.schema_migrations TO %I', target_role); EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE exchange.transfers, exchange.accepted_hourly_usage TO %I', target_role); EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE exchange.reservation_counters FROM %I', target_role); EXECUTE format('GRANT SELECT, UPDATE ON TABLE exchange.reservation_counters TO %I', target_role); END $grant$;",
            connection,
            transaction);
        await grantCommand.ExecuteNonQueryAsync(cancellationToken);
    }

    private sealed record Migration(int Version, string Sql, string Checksum)
    {
        public static Migration Load(int version, string resourceName)
        {
            using var stream = typeof(ExchangeMigrator).Assembly.GetManifestResourceStream(resourceName)
                ?? throw new InvalidOperationException($"Missing embedded migration resource {resourceName}.");
            using var reader = new StreamReader(stream, Encoding.UTF8);
            var sql = reader.ReadToEnd();
            return new Migration(version, sql, Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(sql))));
        }
    }
}
