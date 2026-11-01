namespace Defender.TravelCalendarService.Domain.Exceptions;

public sealed class TravelItineraryVersionConflictException(long currentVersion)
    : TravelCalendarDomainException("TRAVEL_ITINERARY_VERSION_CONFLICT", "Itinerary changed. Reload and retry.")
{
    public long CurrentVersion { get; } = currentVersion;
}
