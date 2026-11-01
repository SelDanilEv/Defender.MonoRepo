using System.Globalization;
using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public interface INominatimClient
{
    Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct);
    Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct);
}

public sealed class NominatimClient(HttpClient client, IOptions<GeoOptions> options, GeoRateLimiters limiters) : INominatimClient
{
    private const string Provider = "Nominatim";
    private const string Source = "nominatim";
    private const double BiasHalfSpanDegrees = 1;

    public async Task<IReadOnlyList<GeoSearchResultDto>> SearchAsync(GeoSearchRequest request, CancellationToken ct)
    {
        var url = $"{GeoHttp.BaseUrl(options.Value.NominatimBaseUrl)}/search?q={Uri.EscapeDataString(request.Query)}&format=jsonv2&addressdetails=1&limit={request.Limit}&accept-language={Uri.EscapeDataString(request.Lang)}";
        if (request.Lat is { } lat && request.Lon is { } lon)
            url += $"&viewbox={GeoHttp.Number(lon - BiasHalfSpanDegrees)},{GeoHttp.Number(lat + BiasHalfSpanDegrees)},{GeoHttp.Number(lon + BiasHalfSpanDegrees)},{GeoHttp.Number(lat - BiasHalfSpanDegrees)}";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, limiters.Nominatim, Provider, ct);
        if (document.RootElement.ValueKind != JsonValueKind.Array) return [];
        return document.RootElement.EnumerateArray().Select(Parse).OfType<GeoSearchResultDto>().ToList();
    }

    public async Task<GeoSearchResultDto?> ReverseAsync(double lat, double lng, string lang, CancellationToken ct)
    {
        var url = $"{GeoHttp.BaseUrl(options.Value.NominatimBaseUrl)}/reverse?lat={GeoHttp.Number(lat)}&lon={GeoHttp.Number(lng)}&format=jsonv2&addressdetails=1&accept-language={Uri.EscapeDataString(lang)}";
        using var document = await GeoHttp.GetJsonAsync(client, url, options.Value, limiters.Nominatim, Provider, ct);
        return document.RootElement.ValueKind == JsonValueKind.Object ? Parse(document.RootElement) : null;
    }

    private static GeoSearchResultDto? Parse(JsonElement item)
    {
        if (!TryNumber(item, "lat", out var lat) || !TryNumber(item, "lon", out var lon)) return null;
        var address = item.TryGetProperty("address", out var found) ? found : default;
        var city = Text(address, "city") ?? Text(address, "town") ?? Text(address, "village") ?? Text(address, "municipality");
        return GeoResultFactory.Create(
            Text(item, "name"), Text(address, "country"), city, Text(address, "road"), Text(address, "house_number"),
            Text(item, "category"), Text(item, "type"), lat, lon, Source);
    }

    private static bool TryNumber(JsonElement element, string name, out double value)
    {
        value = 0;
        if (!element.TryGetProperty(name, out var property)) return false;
        return property.ValueKind == JsonValueKind.Number
            ? property.TryGetDouble(out value)
            : double.TryParse(property.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out value);
    }

    private static string? Text(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
