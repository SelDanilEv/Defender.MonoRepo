using Defender.TravelCalendarService.Domain.Exceptions;

namespace Defender.TravelCalendarService.Application.Geo;

public sealed class GeoProviderException(string message, Exception? innerException = null)
    : TravelCalendarDomainException("TRAVEL_GEO_UPSTREAM_FAILED", message)
{
    public Exception? Cause { get; } = innerException;
}
