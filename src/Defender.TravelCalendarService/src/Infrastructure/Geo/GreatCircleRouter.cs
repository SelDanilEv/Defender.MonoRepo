using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public static class GreatCircleRouter
{
    private const double SampleSpacingMeters = 50_000;
    private const int MinPointsPerSegment = 2;
    private const int MaxPointsPerSegment = 500;
    private const double FlightSpeedMetersPerSecond = 800_000.0 / 3600;
    private const int FlightOverheadSeconds = 30 * 60;
    private const double FerrySpeedMetersPerSecond = 30_000.0 / 3600;

    public static RoutePreviewResponse Route(TransportMode mode, IReadOnlyList<GeoPointDto> points)
    {
        var sampled = new List<GeoPointDto> { points[0] };
        double distance = 0;
        double duration = 0;
        for (var i = 1; i < points.Count; i++)
        {
            var segmentDistance = GeoMath.HaversineMeters(points[i - 1], points[i]);
            sampled.AddRange(SampleSegment(points[i - 1], points[i], segmentDistance).Skip(1));
            distance += segmentDistance;
            duration += EstimateSeconds(mode, segmentDistance);
        }

        return RouteGeometry.Build(RouteSource.GreatCircle, sampled, (int)Math.Round(distance), (int)Math.Round(duration), true);
    }

    public static IReadOnlyList<GeoPointDto> SampleSegment(GeoPointDto from, GeoPointDto to, double distanceMeters)
    {
        var count = Math.Clamp((int)Math.Ceiling(distanceMeters / SampleSpacingMeters) + 1, MinPointsPerSegment, MaxPointsPerSegment);
        var angularDistance = distanceMeters / GeoMath.EarthRadiusMeters;
        var points = new List<GeoPointDto>(count) { from };
        for (var i = 1; i < count - 1; i++) points.Add(GeoMath.Interpolate(from, to, (double)i / (count - 1), angularDistance));
        points.Add(to);
        return points;
    }

    public static double EstimateSeconds(TransportMode mode, double distanceMeters) => mode == TransportMode.Flight
        ? distanceMeters / FlightSpeedMetersPerSecond + FlightOverheadSeconds
        : distanceMeters / FerrySpeedMetersPerSecond;
}
