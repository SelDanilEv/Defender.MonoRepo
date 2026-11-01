using System.Globalization;
using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

internal static class GeoHttp
{
    public static async Task<JsonDocument> GetJsonAsync(HttpClient client, string url, GeoOptions options, ProviderRateLimiter? limiter, string provider, CancellationToken ct)
    {
        var userAgent = options.UserAgent;
        if (limiter is not null) await limiter.WaitAsync(ct);
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.TryAddWithoutValidation("User-Agent", userAgent);
        request.Headers.TryAddWithoutValidation("Accept", "application/json");
        try
        {
            using var response = await client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode) throw new GeoProviderException($"{provider} returned HTTP {(int)response.StatusCode}.");
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        }
        catch (HttpRequestException exception)
        {
            throw new GeoProviderException($"{provider} request failed.", exception);
        }
        catch (JsonException exception)
        {
            throw new GeoProviderException($"{provider} returned invalid JSON.", exception);
        }
        catch (OperationCanceledException exception) when (!ct.IsCancellationRequested)
        {
            throw new GeoProviderException($"{provider} request timed out.", exception);
        }
    }

    public static string Number(double value) => value.ToString("0.######", CultureInfo.InvariantCulture);

    public static string BaseUrl(string url) => url.TrimEnd('/');
}
