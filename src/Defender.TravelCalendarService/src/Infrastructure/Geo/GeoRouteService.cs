using Defender.DistributedCache;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public sealed class GeoRouteService(IFossgisOsrmClient osrm, TransitousRouteProvider transitous) : IGeoRouteService
{
    public async Task<RoutePreviewResponse> PreviewAsync(RoutePreviewRequest request, CancellationToken ct)
    {
        if (RouteProfiles.Road(request.Mode) is { } profile)
        {
            var path = await osrm.RouteAsync(profile, request.Points, ct);
            return RouteGeometry.Build(RouteSource.FossgisOsrm, path.Points, path.DistanceMeters, path.DurationSeconds, false);
        }

        if (RouteProfiles.IsTransit(request.Mode)) return await transitous.RouteAsync(request.Points, request.DepartAt, ct);
        if (RouteProfiles.IsGreatCircle(request.Mode)) return GreatCircleRouter.Route(request.Mode, request.Points);
        return RouteGeometry.Straight(request.Points);
    }
}

public sealed class CachedGeoRouteService(IGeoRouteService inner, IDistributedCache cache) : IGeoRouteService
{
    public async Task<RoutePreviewResponse> PreviewAsync(RoutePreviewRequest request, CancellationToken ct)
    {
        var (key, ttl) = CacheTarget(request);
        if (key is null) return await inner.PreviewAsync(request, ct);
        var cached = await cache.Get<RoutePreviewResponse>(key);
        if (cached is not null) return cached;
        var response = await inner.PreviewAsync(request, ct);
        if (response.RouteSource is RouteSource.FossgisOsrm or RouteSource.Transitous) await cache.Add(_ => key, response, ttl);
        return response;
    }

    private static (string? Key, TimeSpan Ttl) CacheTarget(RoutePreviewRequest request)
    {
        if (RouteProfiles.Road(request.Mode) is { } profile) return (GeoCacheKeys.Route(RouteProfiles.CacheName(profile), request.Points), GeoCacheKeys.RoadRouteTtl);
        if (RouteProfiles.IsTransit(request.Mode)) return (GeoCacheKeys.Transitous(request.Points), GeoCacheKeys.TransitousTtl);
        return (null, TimeSpan.Zero);
    }
}
