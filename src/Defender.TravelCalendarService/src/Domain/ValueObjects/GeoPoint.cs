using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Exceptions;

namespace Defender.TravelCalendarService.Domain.ValueObjects;

public sealed record GeoPoint
{
    public double Lat { get; }
    public double Lng { get; }

    public GeoPoint(double lat, double lng)
    {
        if (!double.IsFinite(lat) || lat is < -90 or > 90 || !double.IsFinite(lng) || lng is < -180 or > 180)
        {
            throw new TravelCalendarValidationException(
                TravelItineraryErrorCodes.CoordinatesInvalid,
                "Latitude must be within -90..90 and longitude within -180..180.");
        }

        Lat = lat;
        Lng = lng;
    }
}
