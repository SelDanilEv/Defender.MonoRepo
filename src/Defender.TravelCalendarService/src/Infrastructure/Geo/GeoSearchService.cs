using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public sealed class GeoSearchService(IPhotonClient photon, INominatimClient nominatim) : IGeoSearchService
{
    public async Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct)
    {
        if (request.Autocomplete) return await photon.SearchAsync(request, ct);
        try
        {
            var results = await photon.SearchAsync(request, ct);
            if (results.Count > 0) return results;
        }
        catch (GeoProviderException)
        {
        }

        return await nominatim.SearchAsync(request, ct);
    }

    public async Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct)
    {
        try
        {
            var result = await photon.ReverseAsync(lat, lng, lang, ct);
            if (result is not null) return result;
        }
        catch (GeoProviderException)
        {
        }

        return await nominatim.ReverseAsync(lat, lng, lang, ct);
    }
}
