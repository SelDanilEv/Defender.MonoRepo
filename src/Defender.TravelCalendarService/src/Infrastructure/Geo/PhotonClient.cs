using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public interface IPhotonClient
{
    Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct);
    Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct);
}

public sealed class PhotonClient(HttpClient client, IOptions<GeoOptions> options) : IPhotonClient
{
    private const string Provider = "Photon";
    private const string Source = "photon";
    private static readonly HashSet<string> SupportedLanguages = ["en", "de", "fr", "it"];

    public async Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct)
    {
        var url = $"{GeoHttp.BaseUrl(options.Value.PhotonBaseUrl)}/api/?q={Uri.EscapeDataString(request.Query)}&limit={request.Limit}{LanguageParameter(request.Lang)}";
        if (request.Lat is { } lat && request.Lon is { } lon) url += $"&lat={GeoHttp.Number(lat)}&lon={GeoHttp.Number(lon)}";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, null, Provider, ct);
        return ParseFeatures(document.RootElement);
    }

    public async Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct)
    {
        var url = $"{GeoHttp.BaseUrl(options.Value.PhotonBaseUrl)}/reverse?lat={GeoHttp.Number(lat)}&lon={GeoHttp.Number(lng)}{LanguageParameter(lang)}";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, null, Provider, ct);
        return ParseFeatures(document.RootElement).FirstOrDefault();
    }

    private static string LanguageParameter(string lang) => SupportedLanguages.Contains(lang) ? $"&lang={lang}" : string.Empty;

    private static IReadOnlyList<GeoSearchResultDto> ParseFeatures(JsonElement root)
    {
        if (!root.TryGetProperty("features", out var features) || features.ValueKind != JsonValueKind.Array) return [];
        var results = new List<GeoSearchResultDto>();
        foreach (var feature in features.EnumerateArray())
        {
            if (!feature.TryGetProperty("geometry", out var geometry) || !geometry.TryGetProperty("coordinates", out var coordinates) || coordinates.GetArrayLength() < 2) continue;
            var properties = feature.TryGetProperty("properties", out var found) ? found : default;
            results.Add(GeoResultFactory.Create(
                Text(properties, "name"), Text(properties, "country"), Text(properties, "city"), Text(properties, "street"),
                Text(properties, "housenumber"), Text(properties, "osm_key"), Text(properties, "osm_value"),
                coordinates[1].GetDouble(), coordinates[0].GetDouble(), Source));
        }

        return results;
    }

    private static string? Text(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
