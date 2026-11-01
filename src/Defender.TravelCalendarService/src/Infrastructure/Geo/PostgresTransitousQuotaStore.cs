using Defender.DistributedCache.Configuration.Options;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public sealed class PostgresTransitousQuotaStore(
    IOptions<DistributedCacheOptions> options,
    ILogger<PostgresTransitousQuotaStore> logger) : ITransitousQuotaStore
{
    private const string SchemaSql = """
        CREATE TABLE IF NOT EXISTS public.geo_transitous_quota_guard (
            id smallint PRIMARY KEY CHECK (id = 1)
        );
        CREATE TABLE IF NOT EXISTS public.geo_transitous_quota_reservations (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            reserved_at timestamp with time zone NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ix_geo_transitous_quota_reservations_reserved_at
            ON public.geo_transitous_quota_reservations (reserved_at);
        INSERT INTO public.geo_transitous_quota_guard (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
        """;

    public async Task<TransitousQuotaReservationResult> TryReserveAsync(int configuredLimit, CancellationToken cancellationToken)
    {
        var limit = Math.Clamp(configuredLimit, 0, TransitousQuotaLimits.MaximumRolling24HourReservations);
        if (limit == 0) return TransitousQuotaReservationResult.Exhausted;

        try
        {
            await using var connection = new NpgsqlConnection(options.Value.ConnectionString);
            await connection.OpenAsync(cancellationToken);
            await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

            await ExecuteAsync(connection, transaction, "SELECT pg_advisory_xact_lock(904112, 1);", cancellationToken);
            await ExecuteAsync(connection, transaction, SchemaSql, cancellationToken);
            await ExecuteScalarAsync(connection, transaction, "SELECT id FROM public.geo_transitous_quota_guard WHERE id = 1 FOR UPDATE;", cancellationToken);
            await ExecuteAsync(connection, transaction, "DELETE FROM public.geo_transitous_quota_reservations WHERE reserved_at <= clock_timestamp() - INTERVAL '24 hours';", cancellationToken);
            var activeReservations = (long)(await ExecuteScalarAsync(connection, transaction, "SELECT COUNT(*) FROM public.geo_transitous_quota_reservations;", cancellationToken))!;
            if (activeReservations >= limit)
            {
                await transaction.CommitAsync(cancellationToken);
                return TransitousQuotaReservationResult.Exhausted;
            }

            await ExecuteAsync(connection, transaction, "INSERT INTO public.geo_transitous_quota_reservations (reserved_at) VALUES (clock_timestamp());", cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return TransitousQuotaReservationResult.Reserved;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception exception) when (IsDatabaseUnavailable(exception))
        {
            logger.LogWarning("Transitous quota reservation failed closed with {ExceptionType}.", exception.GetType().Name);
            return TransitousQuotaReservationResult.Unavailable;
        }
    }

    private static bool IsDatabaseUnavailable(Exception exception) => exception is NpgsqlException or TimeoutException or ArgumentException or InvalidOperationException;

    private static async Task ExecuteAsync(NpgsqlConnection connection, NpgsqlTransaction transaction, string sql, CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task<object?> ExecuteScalarAsync(NpgsqlConnection connection, NpgsqlTransaction transaction, string sql, CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        return await command.ExecuteScalarAsync(cancellationToken);
    }
}
