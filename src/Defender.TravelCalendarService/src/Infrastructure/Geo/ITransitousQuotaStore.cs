namespace Defender.TravelCalendarService.Infrastructure.Geo;

public enum TransitousQuotaReservationResult
{
    Reserved,
    Exhausted,
    Unavailable
}

public static class TransitousQuotaLimits
{
    public const int MaximumRolling24HourReservations = 720;
}

public interface ITransitousQuotaStore
{
    Task<TransitousQuotaReservationResult> TryReserveAsync(int configuredLimit, CancellationToken cancellationToken);
}
