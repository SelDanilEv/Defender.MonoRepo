using System.Globalization;
using Defender.Common.Attributes;
using Defender.Common.Consts;
using Defender.Portal.Application.Common.Interfaces.Wrappers;
using Defender.Portal.Application.DTOs.TravelCalendar;
using Defender.Portal.Application.Models.ApiRequests.TravelCalendar;
using Defender.Portal.Infrastructure.Clients.TravelCalendar;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;

namespace Defender.Portal.WebUI.Controllers.V1;

[ApiController]
[Route("api/travelcalendar")]
[Auth(Roles.User)]
[TravelModelStateValidation]
public sealed class TravelItineraryController(ITravelItineraryWrapper wrapper) : ControllerBase
{
    [HttpGet("events/{eventId:guid}/itinerary")]
    public Task<IActionResult> GetItinerary(Guid eventId, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Get, ItineraryPath(eventId), null, cancellationToken);

    [HttpPut("events/{eventId:guid}/itinerary")]
    public Task<IActionResult> ReplaceItinerary(Guid eventId, [FromBody] ReplaceItineraryRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Put, ItineraryPath(eventId), request, cancellationToken);

    [HttpPost("events/{eventId:guid}/itinerary/validate")]
    public Task<IActionResult> ValidateItinerary(Guid eventId, [FromBody] ValidateItineraryRequest request, CancellationToken cancellationToken = default)
        => SendAsync<ValidateItineraryResponseDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/validate", request, cancellationToken);

    [HttpPost("events/{eventId:guid}/itinerary/stops")]
    public Task<IActionResult> CreateStop(Guid eventId, [FromBody] UpsertStopRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/stops", request, cancellationToken, StatusCodes.Status201Created);

    [HttpPut("events/{eventId:guid}/itinerary/stops/{stopId:guid}")]
    public Task<IActionResult> UpdateStop(Guid eventId, Guid stopId, [FromBody] UpsertStopRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Put, $"{ItineraryPath(eventId)}/stops/{stopId}", request, cancellationToken);

    [HttpDelete("events/{eventId:guid}/itinerary/stops/{stopId:guid}")]
    public Task<IActionResult> DeleteStop(Guid eventId, Guid stopId, [FromBody] DeleteItineraryItemRequest request, [FromQuery] bool cascade = false, CancellationToken cancellationToken = default)
    {
        var path = AddQuery($"{ItineraryPath(eventId)}/stops/{stopId}", ("cascade", cascade ? "true" : "false"));
        return SendAsync<TravelItineraryDto>(HttpMethod.Delete, path, request, cancellationToken);
    }

    [HttpPost("events/{eventId:guid}/itinerary/stops/reorder")]
    public Task<IActionResult> ReorderStops(Guid eventId, [FromBody] ReorderStopsRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/stops/reorder", request, cancellationToken);

    [HttpPost("events/{eventId:guid}/itinerary/legs")]
    public Task<IActionResult> CreateLeg(Guid eventId, [FromBody] UpsertLegRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/legs", request, cancellationToken, StatusCodes.Status201Created);

    [HttpPut("events/{eventId:guid}/itinerary/legs/{legId:guid}")]
    public Task<IActionResult> UpdateLeg(Guid eventId, Guid legId, [FromBody] UpsertLegRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Put, $"{ItineraryPath(eventId)}/legs/{legId}", request, cancellationToken);

    [HttpDelete("events/{eventId:guid}/itinerary/legs/{legId:guid}")]
    public Task<IActionResult> DeleteLeg(Guid eventId, Guid legId, [FromBody] DeleteItineraryItemRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"{ItineraryPath(eventId)}/legs/{legId}", request, cancellationToken);

    [HttpPost("events/{eventId:guid}/itinerary/legs/{legId:guid}/route")]
    public Task<IActionResult> ComputeLegRoute(Guid eventId, Guid legId, [FromBody] ComputeLegRouteRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/legs/{legId}/route", request, cancellationToken);

    [HttpPost("events/{eventId:guid}/itinerary/places")]
    public Task<IActionResult> CreatePlace(Guid eventId, [FromBody] UpsertPlaceRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Post, $"{ItineraryPath(eventId)}/places", request, cancellationToken, StatusCodes.Status201Created);

    [HttpPut("events/{eventId:guid}/itinerary/places/{placeId:guid}")]
    public Task<IActionResult> UpdatePlace(Guid eventId, Guid placeId, [FromBody] UpsertPlaceRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Put, $"{ItineraryPath(eventId)}/places/{placeId}", request, cancellationToken);

    [HttpDelete("events/{eventId:guid}/itinerary/places/{placeId:guid}")]
    public Task<IActionResult> DeletePlace(Guid eventId, Guid placeId, [FromBody] DeleteItineraryItemRequest request, CancellationToken cancellationToken = default)
        => SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"{ItineraryPath(eventId)}/places/{placeId}", request, cancellationToken);

    [HttpGet("geo/search")]
    public async Task<IActionResult> SearchGeo([FromQuery] string q, [FromQuery] double? lat, [FromQuery] double? lon, [FromQuery] int? limit, [FromQuery] string? lang, [FromQuery] bool? autocomplete = null, CancellationToken cancellationToken = default)
    {
        var query = new Dictionary<string, string?>
        {
            ["q"] = q,
            ["lat"] = Format(lat),
            ["lon"] = Format(lon),
            ["limit"] = limit?.ToString(CultureInfo.InvariantCulture),
            ["lang"] = lang,
            ["autocomplete"] = autocomplete?.ToString().ToLowerInvariant(),
        };
        var path = AddQuery("/geo/search", query);
        return await SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, path, null, cancellationToken);
    }

    [HttpGet("geo/reverse")]
    public async Task<IActionResult> ReverseGeo([FromQuery] double lat, [FromQuery] double lng, CancellationToken cancellationToken = default)
    {
        var path = AddQuery("/geo/reverse", new Dictionary<string, string?>
        {
            ["lat"] = Format(lat),
            ["lng"] = Format(lng),
        });
        return await SendAsync<GeoSearchResultDto>(HttpMethod.Get, path, null, cancellationToken);
    }

    [HttpPost("geo/route")]
    public Task<IActionResult> PreviewRoute([FromBody] RoutePreviewRequest request, CancellationToken cancellationToken = default)
        => SendAsync<RoutePreviewResponse>(HttpMethod.Post, "/geo/route", request, cancellationToken);

    private async Task<IActionResult> SendAsync<TResponse>(HttpMethod method, string path, object? request, CancellationToken cancellationToken, int successStatusCode = StatusCodes.Status200OK)
    {
        try
        {
            var response = await wrapper.SendAsync<TResponse>(method, path, request, cancellationToken);
            return successStatusCode == StatusCodes.Status200OK ? Ok(response) : StatusCode(successStatusCode, response);
        }
        catch (TravelCalendarUpstreamException exception)
        {
            var problem = new ProblemDetails
            {
                Detail = exception.Message,
                Status = exception.Status,
            };
            if (exception.Code is not null)
            {
                problem.Extensions["code"] = exception.Code;
            }

            if (exception.Data["currentVersion"] is long currentVersion)
            {
                problem.Extensions["currentVersion"] = currentVersion;
            }

            return new ObjectResult(problem) { StatusCode = exception.Status };
        }
    }

    private static string ItineraryPath(Guid eventId) => $"/events/{eventId}/itinerary";

    private static string AddQuery(string path, params (string Key, string? Value)[] values)
        => AddQuery(path, values.ToDictionary(value => value.Key, value => value.Value));

    private static string AddQuery(string path, IDictionary<string, string?> values)
        => QueryHelpers.AddQueryString(path, values.ToDictionary(value => value.Key, value => value.Value));

    private static string? Format(double? value) => value?.ToString(CultureInfo.InvariantCulture);

    private static string Format(double value) => value.ToString(CultureInfo.InvariantCulture);
}
