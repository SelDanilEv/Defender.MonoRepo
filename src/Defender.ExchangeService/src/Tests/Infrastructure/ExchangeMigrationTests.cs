using Defender.ExchangeService.Infrastructure;
using Npgsql;

namespace Defender.ExchangeService.Tests.Infrastructure;

[Collection("Exchange PostgreSQL")]
public sealed class ExchangeMigrationTests(PostgresExchangeFixture fixture) : IAsyncLifetime
{
    public Task InitializeAsync() => fixture.ResetSchemaAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task MigrateAsync_WhenCalledTwice_RecordsOneCompatibleMigration()
    {
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        var store = new PostgresTransferStore(fixture.DataSource);

        Assert.True(await store.CheckHealthAsync(CancellationToken.None));
        Assert.Equal(2, await ReadIntAsync("SELECT count(*)::int FROM exchange.schema_migrations;"));
    }

    [Fact]
    public async Task CheckHealthAsync_WhenAdditiveFutureVersionExists_AcceptsCompatibleSchema()
    {
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await ExecuteAsync("INSERT INTO exchange.schema_migrations (version, checksum) VALUES (3, 'future-additive');");
        var store = new PostgresTransferStore(fixture.DataSource);

        Assert.True(await store.CheckHealthAsync(CancellationToken.None));
    }

    [Fact]
    public async Task CheckHealthAsync_WhenRoleCanReadLedgerButLacksTableDml_ReturnsFalse()
    {
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await ExecuteAsync("CREATE ROLE exchange_test_readonly LOGIN PASSWORD 'exchange_test_readonly'; GRANT USAGE ON SCHEMA exchange TO exchange_test_readonly; GRANT SELECT ON TABLE exchange.schema_migrations TO exchange_test_readonly;");
        var restrictedConnectionString = new NpgsqlConnectionStringBuilder(fixture.ConnectionString)
        {
            Username = "exchange_test_readonly",
            Password = "exchange_test_readonly"
        }.ConnectionString;
        await using var restrictedDataSource = new NpgsqlDataSourceBuilder(restrictedConnectionString).Build();

        try
        {
            Assert.False(await new PostgresTransferStore(restrictedDataSource).CheckHealthAsync(CancellationToken.None));
        }
        finally
        {
            await restrictedDataSource.DisposeAsync();
            await ExecuteAsync("DROP OWNED BY exchange_test_readonly; DROP ROLE IF EXISTS exchange_test_readonly;");
        }
    }

    [Fact]
    public async Task MigrateAsync_WhenRuntimeRoleExists_GrantsSchemaAndTableAccess()
    {
        await ExecuteAsync("CREATE ROLE exchange_test_runtime LOGIN PASSWORD 'exchange_test_runtime';");
        try
        {
            await ExchangeMigrator.MigrateAsync(fixture.DataSource, "exchange_test_runtime", CancellationToken.None);

            Assert.True(await ReadBoolAsync("SELECT has_schema_privilege('exchange_test_runtime', 'exchange', 'USAGE');"));
            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_runtime', 'exchange.transfers', 'SELECT') AND has_table_privilege('exchange_test_runtime', 'exchange.transfers', 'INSERT') AND has_table_privilege('exchange_test_runtime', 'exchange.transfers', 'UPDATE') AND has_table_privilege('exchange_test_runtime', 'exchange.transfers', 'DELETE');"));
            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_runtime', 'exchange.reservation_counters', 'SELECT') AND has_table_privilege('exchange_test_runtime', 'exchange.reservation_counters', 'UPDATE');"));
            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_runtime', 'exchange.accepted_hourly_usage', 'SELECT') AND has_table_privilege('exchange_test_runtime', 'exchange.accepted_hourly_usage', 'INSERT') AND has_table_privilege('exchange_test_runtime', 'exchange.accepted_hourly_usage', 'UPDATE') AND has_table_privilege('exchange_test_runtime', 'exchange.accepted_hourly_usage', 'DELETE');"));
            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_runtime', 'exchange.schema_migrations', 'SELECT') AND NOT has_table_privilege('exchange_test_runtime', 'exchange.schema_migrations', 'INSERT');"));
            await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync("SET ROLE exchange_test_runtime; INSERT INTO exchange.schema_migrations (version, checksum) VALUES (100, 'forbidden');"));

            var runtimeConnectionString = new NpgsqlConnectionStringBuilder(fixture.ConnectionString)
            {
                Username = "exchange_test_runtime",
                Password = "exchange_test_runtime"
            }.ConnectionString;
            await using var runtimeDataSource = new NpgsqlDataSourceBuilder(runtimeConnectionString).Build();
            Assert.True(await new PostgresTransferStore(runtimeDataSource).CheckHealthAsync(CancellationToken.None));
        }
        finally
        {
            await ExecuteAsync("DROP OWNED BY exchange_test_runtime; DROP ROLE IF EXISTS exchange_test_runtime;");
        }
    }

    [Fact]
    public async Task MigrateAsync_WhenCounterInsertDeletePrivilegesExist_RevokesThemOnRerun()
    {
        await ExecuteAsync("CREATE ROLE exchange_test_counter_runtime;");
        try
        {
            await ExchangeMigrator.MigrateAsync(fixture.DataSource, "exchange_test_counter_runtime", CancellationToken.None);
            await ExecuteAsync("GRANT INSERT, DELETE ON TABLE exchange.reservation_counters TO exchange_test_counter_runtime;");

            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'INSERT') AND has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'DELETE');"));

            await ExchangeMigrator.MigrateAsync(fixture.DataSource, "exchange_test_counter_runtime", CancellationToken.None);

            Assert.True(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'SELECT') AND has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'UPDATE');"));
            Assert.False(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'INSERT');"));
            Assert.False(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'DELETE');"));
            Assert.False(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'TRUNCATE');"));
            Assert.False(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'REFERENCES');"));
            Assert.False(await ReadBoolAsync("SELECT has_table_privilege('exchange_test_counter_runtime', 'exchange.reservation_counters', 'TRIGGER');"));
        }
        finally
        {
            await ExecuteAsync("DROP OWNED BY exchange_test_counter_runtime; DROP ROLE IF EXISTS exchange_test_counter_runtime;");
        }
    }

    [Fact]
    public async Task MigrateAsync_WhenConfiguredRuntimeRoleDoesNotExist_RollsBackSchema()
    {
        await Assert.ThrowsAsync<PostgresException>(() =>
            ExchangeMigrator.MigrateAsync(fixture.DataSource, "missing_exchange_runtime", CancellationToken.None));

        Assert.False(await ReadBoolAsync("SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'exchange');"));
    }

    [Fact]
    public async Task MigrateAsync_WhenChecksumDiffers_RejectsIncompatibleSchema()
    {
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await ExecuteAsync("UPDATE exchange.schema_migrations SET checksum = 'invalid';");

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None));
    }

    [Fact]
    public async Task MigrateAsync_WhenDatabaseHasUnknownVersion_RejectsIncompatibleSchema()
    {
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await ExecuteAsync("INSERT INTO exchange.schema_migrations (version, checksum) VALUES (99, 'unknown');");

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None));
    }

    private async Task<int> ReadIntAsync(string sql)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return (int)(await command.ExecuteScalarAsync())!;
    }

    private async Task<bool> ReadBoolAsync(string sql)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return (bool)(await command.ExecuteScalarAsync())!;
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
}
