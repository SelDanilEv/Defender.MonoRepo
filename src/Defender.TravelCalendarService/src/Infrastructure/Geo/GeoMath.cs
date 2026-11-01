using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static class GeoMath
{
    public const double EarthRadiusMeters = 6_371_008.8;

    public static double HaversineMeters(GeoPointDto a, GeoPointDto b)
    {
        var lat1 = ToRadians(a.Lat);
        var lat2 = ToRadians(b.Lat);
        var dLat = lat2 - lat1;
        var dLng = ToRadians(b.Lng - a.Lng);
        var h = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) + Math.Cos(lat1) * Math.Cos(lat2) * Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
        return 2 * EarthRadiusMeters * Math.Asin(Math.Min(1, Math.Sqrt(h)));
    }

    public static double PathLengthMeters(IReadOnlyList<GeoPointDto> points)
    {
        double total = 0;
        for (var i = 1; i < points.Count; i++) total += HaversineMeters(points[i - 1], points[i]);
        return total;
    }

    public static GeoPointDto Interpolate(GeoPointDto a, GeoPointDto b, double fraction, double angularDistance)
    {
        var sinDistance = Math.Sin(angularDistance);
        if (Math.Abs(sinDistance) < 1e-9) return new GeoPointDto(a.Lat + (b.Lat - a.Lat) * fraction, a.Lng + (b.Lng - a.Lng) * fraction);
        var weightA = Math.Sin((1 - fraction) * angularDistance) / sinDistance;
        var weightB = Math.Sin(fraction * angularDistance) / sinDistance;
        var lat1 = ToRadians(a.Lat);
        var lng1 = ToRadians(a.Lng);
        var lat2 = ToRadians(b.Lat);
        var lng2 = ToRadians(b.Lng);
        var x = weightA * Math.Cos(lat1) * Math.Cos(lng1) + weightB * Math.Cos(lat2) * Math.Cos(lng2);
        var y = weightA * Math.Cos(lat1) * Math.Sin(lng1) + weightB * Math.Cos(lat2) * Math.Sin(lng2);
        var z = weightA * Math.Sin(lat1) + weightB * Math.Sin(lat2);
        return new GeoPointDto(ToDegrees(Math.Atan2(z, Math.Sqrt(x * x + y * y))), ToDegrees(Math.Atan2(y, x)));
    }

    public static double ToRadians(double degrees) => degrees * Math.PI / 180;

    public static double ToDegrees(double radians) => radians * 180 / Math.PI;
}
