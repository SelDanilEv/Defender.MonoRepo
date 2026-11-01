using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public interface IFossgisOsrmClient
{
    Task<RoutedPath> RouteAsync(RoutedProfile profile, IReadOnlyList<GeoPointDto> points, CancellationToken ct);
}

public sealed class FossgisOsrmClient(HttpClient client, IOptions<GeoOptions> options, GeoRateLimiters limiters) : IFossgisOsrmClient
{
    private const string Provider = "FOSSGIS OSRM";

    public async Task<RoutedPath> RouteAsync(RoutedProfile profile, IReadOnlyList<GeoPointDto> points, CancellationToken ct)
    {
        var coordinates = string.Join(";", points.Select(point => $"{GeoHttp.Number(point.Lng)},{GeoHttp.Number(point.Lat)}"));
        var url = $"{GeoHttp.BaseUrl(options.Value.OsrmBaseUrl)}/routed-{RouteProfiles.CacheName(profile)}/route/v1/driving/{coordinates}?overview=full&geometries=polyline6";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, limiters.Fossgis, Provider, ct);
        var root = document.RootElement;
        if (!root.TryGetProperty("code", out var code) || code.GetString() != "Ok") throw new GeoProviderException($"{Provider} returned no route.");
        if (!root.TryGetProperty("routes", out var routes) || routes.ValueKind != JsonValueKind.Array || routes.GetArrayLength() == 0) throw new GeoProviderException($"{Provider} returned no route.");
        var route = routes[0];
        try
        {
            var geometry = Polyline6.Decode(route.GetProperty("geometry").GetString() ?? string.Empty);
            if (geometry.Count < 2) throw new GeoProviderException($"{Provider} returned an empty geometry.");
            return new RoutedPath((int)Math.Round(route.GetProperty("distance").GetDouble()), (int)Math.Round(route.GetProperty("duration").GetDouble()), geometry);
        }
        catch (Exception exception) when (exception is KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new GeoProviderException($"{Provider} returned an unexpected response.", exception);
        }
    }
}
