namespace Defender.TravelCalendarService.Application.Geo;

public interface IGeoSearchService
{
    Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct);
    Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct);
}
