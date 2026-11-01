using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public enum RoutedProfile
{
    Car,
    Bike,
    Foot
}

public record RoutedPath(int DistanceMeters, int DurationSeconds, IReadOnlyList<GeoPointDto> Points);

public static class RouteProfiles
{
    public static RoutedProfile? Road(TransportMode mode) => mode switch
    {
        TransportMode.Car or TransportMode.Taxi or TransportMode.Bus or TransportMode.Transfer or TransportMode.Rideshare => RoutedProfile.Car,
        TransportMode.Bicycle => RoutedProfile.Bike,
        TransportMode.Walk => RoutedProfile.Foot,
        _ => null
    };

    public static bool IsTransit(TransportMode mode) => mode is TransportMode.Train or TransportMode.Metro or TransportMode.Tram;

    public static bool IsGreatCircle(TransportMode mode) => mode is TransportMode.Flight or TransportMode.Ferry;

    public static string CacheName(RoutedProfile profile) => profile.ToString().ToLowerInvariant();
}

public static class RouteGeometry
{
    public static RoutePreviewResponse Build(RouteSource source, IReadOnlyList<GeoPointDto> points, int distanceMeters, int durationSeconds, bool isApproximation, string? notice = null) =>
        new(source, distanceMeters, durationSeconds, Polyline6.Encode(PolylineSimplifier.Simplify(points)), isApproximation, notice);

    public static RoutePreviewResponse Straight(IReadOnlyList<GeoPointDto> points, string? notice = null) =>
        Build(RouteSource.Straight, points, (int)Math.Round(GeoMath.PathLengthMeters(points)), 0, true, notice);
}
