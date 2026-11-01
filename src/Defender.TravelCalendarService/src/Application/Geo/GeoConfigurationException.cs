using Defender.TravelCalendarService.Domain.Exceptions;

namespace Defender.TravelCalendarService.Application.Geo;

public sealed class GeoConfigurationException(string message)
    : TravelCalendarDomainException("TRAVEL_GEO_CONFIGURATION_INVALID", message);
