using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Defender.Common.Interfaces;
using Defender.Common.Wrapper.Internal;
using Defender.Portal.Application.Configuration.Options;
using Microsoft.Extensions.Options;

namespace Defender.Portal.Infrastructure.Clients.TravelCalendar;

public sealed class TravelItineraryClient(
    HttpClient httpClient,
    IAuthenticationHeaderAccessor authentication,
    IOptions<TravelCalendarOptions> options) : ITravelItineraryClient
{
    private static readonly JsonSerializerOptions JsonOptions = CreateJsonOptions();

    public async Task<TResponse> SendAsync<TResponse>(HttpMethod method, string path, object? request, CancellationToken ct = default)
    {
        using var message = new HttpRequestMessage(method, Url(path));
        message.Headers.Authorization = await authentication.GetAuthenticationHeader(AuthorizationType.User);
        if (request is not null)
        {
            message.Content = JsonContent.Create(request, options: JsonOptions);
        }

        using var response = await httpClient.SendAsync(message, ct);
        await EnsureSuccessAsync(response, ct);
        return (await response.Content.ReadFromJsonAsync<TResponse>(JsonOptions, ct))!;
    }

    private string Url(string path) => $"{options.Value.Url.TrimEnd('/')}/api/V1/travel-calendar{path}";

    private static JsonSerializerOptions CreateJsonOptions()
    {
        var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            PropertyNameCaseInsensitive = true,
        };
        jsonOptions.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
        return jsonOptions;
    }

    private static async Task EnsureSuccessAsync(HttpResponseMessage response, CancellationToken ct)
    {
        if (response.IsSuccessStatusCode)
        {
            return;
        }

        var body = await response.Content.ReadAsStringAsync(ct);
        string? code = null;
        long? currentVersion = null;
        var detail = response.StatusCode.ToString();
        try
        {
            using var document = JsonDocument.Parse(body);
            if (document.RootElement.TryGetProperty("detail", out var detailElement) && detailElement.ValueKind == JsonValueKind.String)
            {
                detail = detailElement.GetString() ?? detail;
            }

            if (document.RootElement.TryGetProperty("code", out var codeElement) && codeElement.ValueKind == JsonValueKind.String)
            {
                code = codeElement.GetString();
            }

            if (document.RootElement.TryGetProperty("currentVersion", out var currentVersionElement) && currentVersionElement.TryGetInt64(out var parsedVersion))
            {
                currentVersion = parsedVersion;
            }
        }
        catch (JsonException)
        {
        }

        var exception = new TravelCalendarUpstreamException((int)response.StatusCode, code, detail);
        if (currentVersion.HasValue)
        {
            exception.Data["currentVersion"] = currentVersion.Value;
        }

        throw exception;
    }
}
