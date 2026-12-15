using Defender.ExchangeService.Application;
using Npgsql;
using System.Globalization;
using System.Security.Cryptography;

namespace Defender.ExchangeService.Infrastructure;

public sealed class PostgresTransferStore : ITransferStore
{
    private const long QuotaLockKey = 6_482_760_315_300_042_118;
    private const int MaximumReservedCodes = 50;
    private const long MaximumReservedBytes = 536_870_912;
    private const long MaximumAcceptedBytesPerHour = 268_435_456;
    private const int MaximumCodeAttempts = 100;
    private const string DatabaseClockSql = """
        WITH database_clock AS MATERIALIZED (
            SELECT clock_timestamp() AS now
        )
        SELECT now, date_trunc('hour', now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
        FROM database_clock;
        """;
    private const string CleanupHourlyUsageSql = """
        WITH database_clock AS MATERIALIZED (
            SELECT clock_timestamp() AS now
        )
        DELETE FROM exchange.accepted_hourly_usage
        WHERE hour_started < (
            SELECT date_trunc('hour', now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
            FROM database_clock
        );
        """;
    private const string HealthSql = """
        SELECT EXISTS (
            SELECT 1
            FROM exchange.schema_migrations
            WHERE version = 1 AND checksum = @checksum
        )
        AND has_schema_privilege(current_user, 'exchange', 'USAGE')
        AND has_table_privilege(current_user, 'exchange.transfers', 'SELECT')
        AND has_table_privilege(current_user, 'exchange.transfers', 'INSERT')
        AND has_table_privilege(current_user, 'exchange.transfers', 'UPDATE')
        AND has_table_privilege(current_user, 'exchange.transfers', 'DELETE')
        AND has_table_privilege(current_user, 'exchange.reservation_counters', 'SELECT')
        AND has_table_privilege(current_user, 'exchange.reservation_counters', 'UPDATE')
        AND has_table_privilege(current_user, 'exchange.accepted_hourly_usage', 'SELECT')
        AND has_table_privilege(current_user, 'exchange.accepted_hourly_usage', 'INSERT')
        AND has_table_privilege(current_user, 'exchange.accepted_hourly_usage', 'UPDATE')
        AND has_table_privilege(current_user, 'exchange.accepted_hourly_usage', 'DELETE');
        """;
    private const string RedeemSql = """
        WITH locked AS MATERIALIZED (
            SELECT code, kind, file_name, mode, payload, consumed, expires_at
            FROM exchange.transfers
            WHERE code = @code
            FOR UPDATE
        ), eligible AS MATERIALIZED (
            SELECT *
            FROM locked
            WHERE expires_at > clock_timestamp()
        ), claimed AS (
            UPDATE exchange.transfers AS transfer
            SET payload = NULL, consumed = TRUE
            FROM eligible
            WHERE transfer.code = eligible.code
              AND eligible.mode = 'SingleUse'
              AND NOT eligible.consumed
            RETURNING eligible.kind, eligible.file_name, eligible.payload
        )
        SELECT kind, file_name, payload FROM claimed
        UNION ALL
        SELECT kind, file_name, payload
        FROM eligible
        WHERE mode = 'MultiUse' AND NOT consumed
        LIMIT 1;
        """;
    private const string CleanupSql = """
        WITH expired AS MATERIALIZED (
            SELECT code, payload_size
            FROM exchange.transfers
            WHERE expires_at <= clock_timestamp()
            ORDER BY expires_at
            LIMIT 100
            FOR UPDATE SKIP LOCKED
        ), deleted AS (
            DELETE FROM exchange.transfers AS transfer
            USING expired
            WHERE transfer.code = expired.code
            RETURNING expired.payload_size
        )
        SELECT count(*)::int, COALESCE(sum(payload_size), 0)::bigint
        FROM deleted;
        """;
    private readonly NpgsqlDataSource dataSource;
    private readonly Func<int> codeGenerator;

    public PostgresTransferStore(NpgsqlDataSource dataSource)
        : this(dataSource, () => RandomNumberGenerator.GetInt32(0, 10_000))
    {
    }

    internal PostgresTransferStore(NpgsqlDataSource dataSource, Func<int> codeGenerator)
    {
        this.dataSource = dataSource ?? throw new ArgumentNullException(nameof(dataSource));
        this.codeGenerator = codeGenerator ?? throw new ArgumentNullException(nameof(codeGenerator));
    }

    public async Task<TransferCreateResult> CreateAsync(TransferUpload upload, CancellationToken cancellationToken)
    {
        TransferRules.Validate(upload);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await AcquireQuotaLockAsync(connection, transaction, cancellationToken);
        var (databaseNow, hourStart) = await ReadDatabaseClockAsync(connection, transaction, cancellationToken);

        await using (var expireHourlyCommand = new NpgsqlCommand(
            "DELETE FROM exchange.accepted_hourly_usage WHERE hour_started < @hour_start;",
            connection,
            transaction))
        {
            expireHourlyCommand.Parameters.AddWithValue("hour_start", hourStart);
            await expireHourlyCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var ensureHourlyCommand = new NpgsqlCommand(
            "INSERT INTO exchange.accepted_hourly_usage (hour_started, accepted_bytes) VALUES (@hour_start, 0) ON CONFLICT (hour_started) DO NOTHING;",
            connection,
            transaction))
        {
            ensureHourlyCommand.Parameters.AddWithValue("hour_start", hourStart);
            await ensureHourlyCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        var (reservedCodes, reservedBytes) = await ReadReservationsAsync(connection, transaction, cancellationToken);
        var acceptedBytes = await ReadAcceptedBytesAsync(connection, transaction, hourStart, cancellationToken);
        var payloadSize = upload.Payload.Length;

        if (reservedCodes >= MaximumReservedCodes)
            return await RejectAsync(transaction, TransferCreateRejection.ReservedCodeLimit, cancellationToken);
        if (reservedBytes + payloadSize > MaximumReservedBytes)
            return await RejectAsync(transaction, TransferCreateRejection.ReservedPayloadLimit, cancellationToken);
        if (acceptedBytes + payloadSize > MaximumAcceptedBytesPerHour)
            return await RejectAsync(transaction, TransferCreateRejection.AcceptedPayloadLimit, cancellationToken);

        DateTime expiresAtUtc = default;
        string? createdCode = null;
        for (var attempt = 0; attempt < MaximumCodeAttempts; attempt++)
        {
            var generatedCode = codeGenerator();
            if (generatedCode is < 0 or >= 10_000)
                throw new InvalidOperationException("Four-digit code generator returned a value outside 0 through 9999.");

            var candidate = generatedCode.ToString("D4", CultureInfo.InvariantCulture);
            await using var insertCommand = new NpgsqlCommand(
                "INSERT INTO exchange.transfers (code, kind, file_name, mode, payload, payload_size, expires_at, consumed, created_at) VALUES (@code, @kind, @file_name, @mode, @payload, @payload_size, @created_at + @ttl, FALSE, @created_at) ON CONFLICT (code) DO NOTHING RETURNING expires_at;",
                connection,
                transaction);
            insertCommand.Parameters.AddWithValue("code", candidate);
            insertCommand.Parameters.AddWithValue("kind", upload.Kind.ToString());
            insertCommand.Parameters.AddWithValue("file_name", (object?)upload.FileName ?? DBNull.Value);
            insertCommand.Parameters.AddWithValue("mode", upload.Mode.ToString());
            insertCommand.Parameters.AddWithValue("payload", upload.Payload);
            insertCommand.Parameters.AddWithValue("payload_size", payloadSize);
            insertCommand.Parameters.AddWithValue("created_at", databaseNow);
            insertCommand.Parameters.AddWithValue("ttl", upload.TimeToLive);
            var expiryValue = await insertCommand.ExecuteScalarAsync(cancellationToken);
            if (expiryValue is null or DBNull) continue;

            createdCode = candidate;
            expiresAtUtc = (DateTime)expiryValue;
            break;
        }

        if (createdCode is null)
        {
            await transaction.CommitAsync(cancellationToken);
            return TransferCreateResult.Rejected(TransferCreateRejection.ReservedCodeLimit);
        }

        await using (var reservationCommand = new NpgsqlCommand(
            "UPDATE exchange.reservation_counters SET reserved_codes = reserved_codes + 1, reserved_bytes = reserved_bytes + @payload_size WHERE singleton = TRUE;",
            connection,
            transaction))
        {
            reservationCommand.Parameters.AddWithValue("payload_size", payloadSize);
            await reservationCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var acceptedCommand = new NpgsqlCommand(
            "UPDATE exchange.accepted_hourly_usage SET accepted_bytes = accepted_bytes + @payload_size WHERE hour_started = @hour_start;",
            connection,
            transaction))
        {
            acceptedCommand.Parameters.AddWithValue("payload_size", payloadSize);
            acceptedCommand.Parameters.AddWithValue("hour_start", hourStart);
            await acceptedCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return TransferCreateResult.Created(createdCode, new DateTimeOffset(DateTime.SpecifyKind(expiresAtUtc, DateTimeKind.Utc)));
    }

    public async Task<TransferPayload?> RedeemAsync(string code, CancellationToken cancellationToken)
    {
        if (!IsFourDigitCode(code)) return null;

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var command = new NpgsqlCommand(RedeemSql, connection, transaction);
        command.Parameters.AddWithValue("code", code);
        TransferPayload? payload = null;
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            if (await reader.ReadAsync(cancellationToken))
            {
                payload = new TransferPayload(
                    Enum.Parse<TransferKind>(reader.GetString(0)),
                    reader.IsDBNull(1) ? null : reader.GetString(1),
                    reader.GetFieldValue<byte[]>(2));
            }
        }

        await transaction.CommitAsync(cancellationToken);
        return payload;
    }

    public async Task<int> CleanupAsync(CancellationToken cancellationToken)
    {
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var lockAcquired = await TryAcquireQuotaLockAsync(connection, transaction, cancellationToken);
        if (!lockAcquired)
        {
            await transaction.CommitAsync(cancellationToken);
            return 0;
        }

        await using (var hourlyCleanupCommand = new NpgsqlCommand(
            CleanupHourlyUsageSql,
            connection,
            transaction))
        {
            await hourlyCleanupCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        int deletedCount;
        long deletedBytes;
        await using (var deleteCommand = new NpgsqlCommand(
            CleanupSql,
            connection,
            transaction))
        await using (var reader = await deleteCommand.ExecuteReaderAsync(cancellationToken))
        {
            await reader.ReadAsync(cancellationToken);
            deletedCount = reader.GetInt32(0);
            deletedBytes = reader.GetInt64(1);
        }

        if (deletedCount > 0)
        {
            await using var reservationCommand = new NpgsqlCommand(
                "UPDATE exchange.reservation_counters SET reserved_codes = reserved_codes - @deleted_count, reserved_bytes = reserved_bytes - @deleted_bytes WHERE singleton = TRUE;",
                connection,
                transaction);
            reservationCommand.Parameters.AddWithValue("deleted_count", deletedCount);
            reservationCommand.Parameters.AddWithValue("deleted_bytes", deletedBytes);
            await reservationCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return deletedCount;
    }

    public async Task<bool> CheckHealthAsync(CancellationToken cancellationToken)
    {
        try
        {
            await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
            await using var command = new NpgsqlCommand(HealthSql, connection);
            command.Parameters.AddWithValue("checksum", ExchangeMigrator.CurrentChecksum);
            return (bool)(await command.ExecuteScalarAsync(cancellationToken))!;
        }
        catch (NpgsqlException)
        {
            return false;
        }
    }

    private static async Task AcquireQuotaLockAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand("SELECT pg_advisory_xact_lock(@lock_key);", connection, transaction);
        command.Parameters.AddWithValue("lock_key", QuotaLockKey);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task<bool> TryAcquireQuotaLockAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand("SELECT pg_try_advisory_xact_lock(@lock_key);", connection, transaction);
        command.Parameters.AddWithValue("lock_key", QuotaLockKey);
        return (bool)(await command.ExecuteScalarAsync(cancellationToken))!;
    }

    private static async Task<(DateTime DatabaseNow, DateTime HourStart)> ReadDatabaseClockAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(DatabaseClockSql, connection, transaction);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        return (reader.GetDateTime(0), reader.GetDateTime(1));
    }

    private static async Task<(int ReservedCodes, long ReservedBytes)> ReadReservationsAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(
            "SELECT reserved_codes, reserved_bytes FROM exchange.reservation_counters WHERE singleton = TRUE;",
            connection,
            transaction);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
            throw new InvalidOperationException("Exchange reservation counter is missing.");
        return (reader.GetInt32(0), reader.GetInt64(1));
    }

    private static async Task<long> ReadAcceptedBytesAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        DateTime hourStart,
        CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(
            "SELECT accepted_bytes FROM exchange.accepted_hourly_usage WHERE hour_started = @hour_start;",
            connection,
            transaction);
        command.Parameters.AddWithValue("hour_start", hourStart);
        return (long)(await command.ExecuteScalarAsync(cancellationToken))!;
    }

    private static async Task<TransferCreateResult> RejectAsync(
        NpgsqlTransaction transaction,
        TransferCreateRejection rejection,
        CancellationToken cancellationToken)
    {
        await transaction.CommitAsync(cancellationToken);
        return TransferCreateResult.Rejected(rejection);
    }

    private static bool IsFourDigitCode(string code) =>
        code is { Length: 4 } && code.All(character => character is >= '0' and <= '9');
}
