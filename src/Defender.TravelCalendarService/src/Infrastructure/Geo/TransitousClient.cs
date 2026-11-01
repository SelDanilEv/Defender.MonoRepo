using System.Globalization;
using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public interface ITransitousClient
{
    Task<RoutedPath?> PlanAsync(GeoPointDto from, GeoPointDto to, DateTimeOffset time, CancellationToken ct);
}

public sealed class TransitousClient(HttpClient client, IOptions<GeoOptions> options, GeoRateLimiters limiters) : ITransitousClient
{
    private const string Provider = "Transitous";

    public async Task<RoutedPath?> PlanAsync(GeoPointDto from, GeoPointDto to, DateTimeOffset time, CancellationToken ct)
    {
        var isoTime = time.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
        var url = $"{GeoHttp.BaseUrl(options.Value.TransitousBaseUrl)}/api/v5/plan?fromPlace={GeoHttp.Number(from.Lat)},{GeoHttp.Number(from.Lng)}&toPlace={GeoHttp.Number(to.Lat)},{GeoHttp.Number(to.Lng)}&time={Uri.EscapeDataString(isoTime)}";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, limiters.Transitous, Provider, ct);
        try
        {
            return ParseFirstItinerary(document.RootElement);
        }
        catch (Exception exception) when (exception is KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new GeoProviderException($"{Provider} returned an unexpected response.", exception);
        }
    }

    private static RoutedPath? ParseFirstItinerary(JsonElement root)
    {
        if (!root.TryGetProperty("itineraries", out var itineraries) || itineraries.ValueKind != JsonValueKind.Array || itineraries.GetArrayLength() == 0) return null;
        var itinerary = itineraries[0];
        var points = new List<GeoPointDto>();
        if (itinerary.TryGetProperty("legs", out var legs) && legs.ValueKind == JsonValueKind.Array)
        {
            foreach (var leg in legs.EnumerateArray())
            {
                if (!leg.TryGetProperty("legGeometry", out var geometry) || !geometry.TryGetProperty("points", out var encoded)) continue;
                var precision = geometry.TryGetProperty("precision", out var value) && value.TryGetInt32(out var parsed) ? parsed : 5;
                foreach (var point in Polyline6.Decode(encoded.GetString() ?? string.Empty, precision))
                    if (points.Count == 0 || points[^1] != point) points.Add(point);
            }
        }

        if (points.Count < 2) return null;
        var duration = itinerary.GetProperty("duration").GetDouble();
        return new RoutedPath((int)Math.Round(GeoMath.PathLengthMeters(points)), (int)Math.Round(duration), points);
    }
}
