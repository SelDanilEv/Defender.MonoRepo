using Defender.ExchangeService.Application;
using Defender.ExchangeService.Infrastructure;
using Npgsql;

namespace Defender.ExchangeService.Tests.Infrastructure;

[Collection("Exchange PostgreSQL")]
public sealed class PostgresTransferStoreTests(PostgresExchangeFixture fixture) : IAsyncLifetime
{
    public async Task InitializeAsync()
    {
        await fixture.ResetSchemaAsync();
        await ExchangeMigrator.MigrateAsync(fixture.DataSource, null, CancellationToken.None);
        await fixture.ResetDatabaseAsync();
    }

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task CreateAsync_PreservesCodeAndMetadataAcrossStoreRestart()
    {
        var store = new PostgresTransferStore(fixture.DataSource, () => 7);
        var created = await store.CreateAsync(CreateUpload([0, 1, 2], TransferMode.MultiUse, TransferKind.File, "plan.txt"), CancellationToken.None);

        Assert.True(created.Succeeded);
        Assert.Equal("0007", created.Code);
        Assert.NotNull(created.ExpiresAtUtc);

        var restartedDataSource = new NpgsqlDataSourceBuilder(fixture.ConnectionString).Build();
        await using (restartedDataSource)
        {
            var restartedStore = new PostgresTransferStore(restartedDataSource);
            var payload = await restartedStore.RedeemAsync("0007", CancellationToken.None);

            Assert.NotNull(payload);
            Assert.Equal(TransferKind.File, payload.Kind);
            Assert.Equal("plan.txt", payload.FileName);
            Assert.Equal(new byte[] { 0, 1, 2 }, payload.Payload);
        }
    }

    [Fact]
    public async Task CreateAsync_WhenGeneratedCodeCollides_RetriesWithoutReplacingExistingTransfer()
    {
        var first = new PostgresTransferStore(fixture.DataSource, () => 123);
        var firstResult = await first.CreateAsync(CreateUpload([1]), CancellationToken.None);
        var generatedValues = new Queue<int>([123, 456]);
        var second = new PostgresTransferStore(fixture.DataSource, generatedValues.Dequeue);

        var secondResult = await second.CreateAsync(CreateUpload([2]), CancellationToken.None);
        var firstPayload = await first.RedeemAsync("0123", CancellationToken.None);
        var secondPayload = await second.RedeemAsync("0456", CancellationToken.None);

        Assert.True(firstResult.Succeeded);
        Assert.True(secondResult.Succeeded);
        Assert.Equal("0456", secondResult.Code);
        Assert.Equal(new byte[] { 1 }, firstPayload!.Payload);
        Assert.Equal(new byte[] { 2 }, secondPayload!.Payload);
    }

    [Fact]
    public async Task CreateAsync_WhenCodeGeneratorExhaustsCollisions_ReturnsCapacityRejection()
    {
        var creator = new PostgresTransferStore(fixture.DataSource, () => 321);
        var created = await creator.CreateAsync(CreateUpload([1]), CancellationToken.None);
        var exhausted = new PostgresTransferStore(fixture.DataSource, () => 321);

        var result = await exhausted.CreateAsync(CreateUpload([2]), CancellationToken.None);

        Assert.True(created.Succeeded);
        Assert.Equal(TransferCreateRejection.ReservedCodeLimit, result.Rejection);
        Assert.Equal(new byte[] { 1 }, (await creator.RedeemAsync("0321", CancellationToken.None))!.Payload);
    }

    [Fact]
    public async Task RedeemAsync_WhenSingleUseIsClaimedConcurrently_ReturnsPayloadOnce()
    {
        var creator = new PostgresTransferStore(fixture.DataSource);
        var created = await creator.CreateAsync(CreateUpload([9, 8, 7]), CancellationToken.None);
        var stores = Enumerable.Range(0, 12).Select(_ => new PostgresTransferStore(fixture.DataSource)).ToArray();

        var claims = await Task.WhenAll(stores.Select(store => store.RedeemAsync(created.Code!, CancellationToken.None)));

        var claimed = Assert.Single(claims, payload => payload is not null);
        Assert.Equal(new byte[] { 9, 8, 7 }, claimed!.Payload);
    }

    [Fact]
    public async Task RedeemAsync_WhenMultiUseIsRead_RepeatedlyReturnsPayloadWithoutMutation()
    {
        var store = new PostgresTransferStore(fixture.DataSource);
        var created = await store.CreateAsync(CreateUpload([4, 5], TransferMode.MultiUse), CancellationToken.None);

        var firstRead = await store.RedeemAsync(created.Code!, CancellationToken.None);
        var secondRead = await store.RedeemAsync(created.Code!, CancellationToken.None);

        Assert.Equal(new byte[] { 4, 5 }, firstRead!.Payload);
        Assert.Equal(new byte[] { 4, 5 }, secondRead!.Payload);
        Assert.Equal(0, await ReadIntAsync("SELECT count(*)::int FROM exchange.transfers WHERE code = @code AND payload IS NULL;", created.Code!));
    }

    [Fact]
    public async Task RedeemAsync_WhenRowLockPassesExpiry_ReturnsNull()
    {
        var store = new PostgresTransferStore(fixture.DataSource);
        var created = await store.CreateAsync(CreateUpload([5]), CancellationToken.None);
        await ExecuteAsync("WITH database_clock AS MATERIALIZED (SELECT clock_timestamp() AS now) UPDATE exchange.transfers AS transfer SET created_at = database_clock.now - interval '59 minutes 59 seconds', expires_at = database_clock.now + interval '1 second' FROM database_clock WHERE transfer.code = @code;", created.Code!);
        await using var lockingConnection = await fixture.DataSource.OpenConnectionAsync();
        await using var lockingTransaction = await lockingConnection.BeginTransactionAsync();
        await using (var lockingCommand = new NpgsqlCommand(
            "SELECT code FROM exchange.transfers WHERE code = @code FOR UPDATE;",
            lockingConnection,
            lockingTransaction))
        {
            lockingCommand.Parameters.AddWithValue("code", created.Code!);
            Assert.Equal(created.Code, await lockingCommand.ExecuteScalarAsync());
        }

        var redeeming = store.RedeemAsync(created.Code!, CancellationToken.None);
        await WaitForRedeemLockWaitAsync();
        await Task.Delay(TimeSpan.FromMilliseconds(1_500));
        await lockingTransaction.CommitAsync();

        Assert.Null(await redeeming);
    }

    [Fact]
    public async Task RedeemAsync_WhenExpiredBeforeCleanup_ReturnsNullAndLeavesRowForCleanup()
    {
        var store = new PostgresTransferStore(fixture.DataSource);
        var created = await store.CreateAsync(CreateUpload([1]), CancellationToken.None);
        await ExecuteAsync("WITH expired_clock AS (SELECT clock_timestamp() AS now) UPDATE exchange.transfers AS transfer SET created_at = expired_clock.now - interval '2 minutes', expires_at = expired_clock.now - interval '1 minute' FROM expired_clock WHERE transfer.code = @code;", created.Code!);

        var payload = await store.RedeemAsync(created.Code!, CancellationToken.None);

        Assert.Null(payload);
        Assert.Equal(1, await ReadIntAsync("SELECT count(*)::int FROM exchange.transfers WHERE code = @code;", created.Code!));
    }

    [Fact]
    public async Task RedeemAsync_WhenSingleUseIsConsumed_KeepsReservationUntilExpiry()
    {
        var store = new PostgresTransferStore(fixture.DataSource);
        var created = await store.CreateAsync(CreateUpload([1]), CancellationToken.None);

        Assert.NotNull(await store.RedeemAsync(created.Code!, CancellationToken.None));
        Assert.Null(await store.RedeemAsync(created.Code!, CancellationToken.None));

        var createResults = await Task.WhenAll(Enumerable.Range(0, 50)
            .Select(_ => store.CreateAsync(CreateUpload([2]), CancellationToken.None)));
        Assert.Equal(49, createResults.Count(result => result.Succeeded));
        Assert.Single(createResults, result => result.Rejection == TransferCreateRejection.ReservedCodeLimit);
    }

    [Fact]
    public async Task CreateAsync_WhenCodeQuotaIsReachedConcurrently_AcceptsOnlyFiftyTransfers()
    {
        var start = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var stores = Enumerable.Range(0, 60).Select(_ => new PostgresTransferStore(fixture.DataSource)).ToArray();
        var requests = stores.Select(async store =>
        {
            await start.Task;
            return await store.CreateAsync(CreateUpload([3]), CancellationToken.None);
        }).ToArray();
        start.SetResult();

        var results = await Task.WhenAll(requests);

        Assert.Equal(50, results.Count(result => result.Succeeded));
        Assert.Equal(10, results.Count(result => result.Rejection == TransferCreateRejection.ReservedCodeLimit));
        Assert.Equal(50, results.Where(result => result.Succeeded).Select(result => result.Code).Distinct().Count());
    }

    [Fact]
    public async Task CreateAsync_WhenReservedBytesReachExactLimit_RejectsNextByte()
    {
        await ExecuteAsync("UPDATE exchange.reservation_counters SET reserved_bytes = 536870909 WHERE singleton = TRUE;");
        var store = new PostgresTransferStore(fixture.DataSource);

        var accepted = await store.CreateAsync(CreateUpload([1, 2, 3]), CancellationToken.None);
        var rejected = await store.CreateAsync(CreateUpload([4]), CancellationToken.None);

        Assert.True(accepted.Succeeded);
        Assert.Equal(TransferCreateRejection.ReservedPayloadLimit, rejected.Rejection);
        Assert.Equal(536_870_912, await ReadLongAsync("SELECT reserved_bytes FROM exchange.reservation_counters WHERE singleton = TRUE;"));
    }

    [Fact]
    public async Task CreateAsync_WhenHourlyAcceptedBytesReachExactLimit_RejectsNextByte()
    {
        await ExecuteAsync("INSERT INTO exchange.accepted_hourly_usage (hour_started, accepted_bytes) VALUES ((date_trunc('hour', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'), 268435453);");
        var store = new PostgresTransferStore(fixture.DataSource);

        var accepted = await store.CreateAsync(CreateUpload([1, 2, 3]), CancellationToken.None);
        var rejected = await store.CreateAsync(CreateUpload([4]), CancellationToken.None);

        Assert.True(accepted.Succeeded);
        Assert.Equal(TransferCreateRejection.AcceptedPayloadLimit, rejected.Rejection);
        Assert.Equal(268_435_456, await ReadLongAsync("SELECT accepted_bytes FROM exchange.accepted_hourly_usage ORDER BY hour_started DESC LIMIT 1;"));
    }

    [Fact]
    public async Task CleanupAsync_WhenTwoStoresRace_DeletesEachExpiredTransferOnce()
    {
        var store = new PostgresTransferStore(fixture.DataSource);
        var created = await Task.WhenAll(Enumerable.Range(0, 10)
            .Select(_ => store.CreateAsync(CreateUpload([1]), CancellationToken.None)));
        await ExecuteAsync("WITH expired_clock AS (SELECT clock_timestamp() AS now) UPDATE exchange.transfers AS transfer SET created_at = expired_clock.now - interval '2 minutes', expires_at = expired_clock.now - interval '1 minute' FROM expired_clock;");
        var stores = new[] { new PostgresTransferStore(fixture.DataSource), new PostgresTransferStore(fixture.DataSource) };
        var start = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        var cleanups = stores.Select(async currentStore =>
        {
            await start.Task;
            return await currentStore.CleanupAsync(CancellationToken.None);
        }).ToArray();
        start.SetResult();

        var deleted = await Task.WhenAll(cleanups);

        Assert.All(created, result => Assert.True(result.Succeeded));
        Assert.Equal(10, deleted.Sum());
        Assert.Equal(0, await ReadIntAsync("SELECT count(*)::int FROM exchange.transfers;"));
        Assert.Equal(0, await ReadIntAsync("SELECT reserved_codes FROM exchange.reservation_counters WHERE singleton = TRUE;"));
        Assert.Equal(0, await ReadLongAsync("SELECT reserved_bytes FROM exchange.reservation_counters WHERE singleton = TRUE;"));
    }

    [Fact]
    public async Task CleanupAsync_WhenMoreExpiredRowsRemain_DeletesAtMostOneHundred()
    {
        await ExecuteAsync("WITH expired_clock AS (SELECT clock_timestamp() AS now) INSERT INTO exchange.transfers (code, kind, file_name, mode, payload, payload_size, expires_at, consumed, created_at) SELECT lpad(code::text, 4, '0'), 'Text', NULL, 'SingleUse', NULL, 0, expired_clock.now - interval '1 minute', TRUE, expired_clock.now - interval '2 minutes' FROM generate_series(0, 49) AS code CROSS JOIN expired_clock;");
        await ExecuteAsync("UPDATE exchange.reservation_counters SET reserved_codes = 50 WHERE singleton = TRUE;");
        var store = new PostgresTransferStore(fixture.DataSource);

        var deleted = await store.CleanupAsync(CancellationToken.None);

        Assert.InRange(deleted, 1, 100);
        Assert.Equal(50, deleted);
        Assert.Equal(0, await ReadIntAsync("SELECT count(*)::int FROM exchange.transfers;"));
    }

    [Fact]
    public async Task Database_WhenTtlExceedsTwentyFourHours_RejectsTransfer()
    {
        var exception = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(
            "WITH database_clock AS (SELECT clock_timestamp() AS now) INSERT INTO exchange.transfers (code, kind, mode, payload, payload_size, created_at, expires_at) SELECT '9999', 'Text', 'SingleUse', decode('01', 'hex'), 1, database_clock.now, database_clock.now + interval '25 hours' FROM database_clock;"));

        Assert.Equal("23514", exception.SqlState);
    }

    [Fact]
    public async Task Database_WhenTtlIsExactlyTwentyFourHours_AcceptsTransfer()
    {
        await ExecuteAsync(
            "WITH database_clock AS (SELECT clock_timestamp() AS now) INSERT INTO exchange.transfers (code, kind, mode, payload, payload_size, created_at, expires_at) SELECT '9997', 'Text', 'SingleUse', decode('01', 'hex'), 1, database_clock.now, database_clock.now + interval '24 hours' FROM database_clock;");

        Assert.Equal(1, await ReadIntAsync("SELECT count(*)::int FROM exchange.transfers WHERE code = '9997';"));
    }

    [Fact]
    public async Task CreateAsync_WhenTtlIsTwentyFourHours_StoresTransfer()
    {
        var store = new PostgresTransferStore(fixture.DataSource);

        var result = await store.CreateAsync(CreateUpload([1, 2, 3], timeToLive: TimeSpan.FromHours(24)), CancellationToken.None);

        Assert.True(result.Succeeded);
    }

    [Fact]
    public async Task Database_WhenPayloadSizeExceedsMaximum_RejectsTransfer()
    {
        var exception = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(
            "WITH database_clock AS MATERIALIZED (SELECT clock_timestamp() AS now) INSERT INTO exchange.transfers (code, kind, mode, payload, payload_size, created_at, expires_at) SELECT '9998', 'Text', 'SingleUse', decode('01', 'hex'), 26214401, database_clock.now, database_clock.now + interval '1 minute' FROM database_clock;"));

        Assert.Equal("23514", exception.SqlState);
    }

    private async Task WaitForRedeemLockWaitAsync()
    {
        for (var attempt = 0; attempt < 20; attempt++)
        {
            if (await ReadIntAsync("SELECT count(*)::int FROM pg_stat_activity WHERE application_name = 'exchange-integration-tests' AND wait_event_type = 'Lock' AND state = 'active';") > 0)
                return;
            await Task.Delay(TimeSpan.FromMilliseconds(50));
        }

        throw new TimeoutException("Redemption did not block on the locked transfer row.");
    }

    private static TransferUpload CreateUpload(
        byte[] payload,
        TransferMode mode = TransferMode.SingleUse,
        TransferKind kind = TransferKind.Text,
        string? fileName = null,
        TimeSpan? timeToLive = null) =>
        new(kind, fileName, mode, payload, timeToLive ?? TimeSpan.FromMinutes(5));

    private async Task<int> ReadIntAsync(string sql, string? code = null)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        if (code is not null) command.Parameters.AddWithValue("code", code);
        return (int)(await command.ExecuteScalarAsync())!;
    }

    private async Task<long> ReadLongAsync(string sql)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return (long)(await command.ExecuteScalarAsync())!;
    }

    private async Task ExecuteAsync(string sql, string? code = null)
    {
        await using var connection = await fixture.DataSource.OpenConnectionAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        if (code is not null) command.Parameters.AddWithValue("code", code);
        await command.ExecuteNonQueryAsync();
    }
}
