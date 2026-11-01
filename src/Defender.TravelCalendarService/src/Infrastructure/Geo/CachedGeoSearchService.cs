using Defender.DistributedCache;
using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public record GeoSearchCacheEntry(List<GeoSearchResultDto> Results);

public record GeoReverseCacheEntry(GeoSearchResultDto? Result);

public sealed class CachedGeoSearchService(IGeoSearchService inner, IDistributedCache cache) : IGeoSearchService
{
    private const int MaxLimit = 10;

    public async Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct)
    {
        var key = GeoCacheKeys.Search(request.Lang, request.Query, request.Lat, request.Lon, request.Autocomplete);
        var entry = await cache.Get(key, async () =>
        {
            var results = await inner.SearchAsync(request with { Limit = MaxLimit }, ct);
            return new GeoSearchCacheEntry(results.ToList());
        }, GeoCacheKeys.SearchTtl);
        return entry?.Results.Take(request.Limit).ToList() ?? [];
    }

    public async Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct)
    {
        var key = GeoCacheKeys.Reverse(lat, lng);
        var entry = await cache.Get(key, async () => new GeoReverseCacheEntry(await inner.ReverseAsync(lat, lng, lang, ct)), GeoCacheKeys.ReverseTtl);
        return entry?.Result;
    }
}
