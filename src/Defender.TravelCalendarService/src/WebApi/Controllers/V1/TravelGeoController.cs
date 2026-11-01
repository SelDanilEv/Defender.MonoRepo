using Defender.Common.Attributes;
using Defender.Common.Consts;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Exceptions;
using Microsoft.AspNetCore.Mvc;

namespace Defender.TravelCalendarService.WebApi.Controllers.V1;

[ApiController]
[Route("api/V1/travel-calendar/geo")]
[Auth(Roles.User)]
public class TravelGeoController(IGeoSearchService search, IGeoRouteService routes) : ControllerBase
{
    private const int MinQueryLength = 2;
    private const int MaxQueryLength = 200;
    private const int MinLimit = 1;
    private const int MaxLimit = 10;
    private const int DefaultLimit = 5;
    private const int MinRoutePoints = 2;
    private const int MaxRoutePoints = 25;
    private const string DefaultLang = "en";

    [HttpGet("search")]
    public async Task<ActionResult<IReadOnlyList<GeoSearchResultDto>>> Search([FromQuery] string? q, [FromQuery] double? lat, [FromQuery] double? lon, [FromQuery] int? limit, [FromQuery] string? lang, [FromQuery] bool? autocomplete = null, CancellationToken ct = default)
    {
        var query = q?.Trim();
        if (query is null || query.Length < MinQueryLength || query.Length > MaxQueryLength) throw Invalid($"q must be {MinQueryLength}..{MaxQueryLength} characters.");
        if (lat.HasValue != lon.HasValue) throw Invalid("lat and lon must be provided together.");
        if (lat.HasValue) ValidateCoordinate(lat.Value, lon!.Value);
        var effectiveLimit = limit ?? DefaultLimit;
        if (effectiveLimit is < MinLimit or > MaxLimit) throw Invalid($"limit must be {MinLimit}..{MaxLimit}.");
        var effectiveLang = string.IsNullOrWhiteSpace(lang) ? DefaultLang : lang.Trim().ToLowerInvariant();
        return Ok(await search.SearchAsync(new GeoSearchRequest(query, lat, lon, effectiveLimit, effectiveLang, autocomplete ?? false), ct));
    }

    [HttpGet("reverse")]
    public async Task<ActionResult<GeoSearchResultDto>> Reverse([FromQuery] double? lat, [FromQuery] double? lng, CancellationToken ct)
    {
        if (!lat.HasValue || !lng.HasValue) throw Invalid("lat and lng are required.");
        ValidateCoordinate(lat.Value, lng.Value);
        var result = await search.ReverseAsync(lat.Value, lng.Value, DefaultLang, ct);
        return result is null ? NotFound() : Ok(result);
    }

    [HttpPost("route")]
    public async Task<ActionResult<RoutePreviewResponse>> Route(RoutePreviewRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.Mode)) throw Invalid("mode is not a valid transport mode.");
        if (request.Points is null || request.Points.Count is < MinRoutePoints or > MaxRoutePoints) throw Invalid($"points must contain {MinRoutePoints}..{MaxRoutePoints} items.");
        foreach (var point in request.Points) ValidateCoordinate(point.Lat, point.Lng);
        return Ok(await routes.PreviewAsync(request, ct));
    }

    private static void ValidateCoordinate(double lat, double lng)
    {
        if (double.IsNaN(lat) || lat is < -90 or > 90) throw Invalid("lat must be within -90..90.");
        if (double.IsNaN(lng) || lng is < -180 or > 180) throw Invalid("lng must be within -180..180.");
    }

    private static TravelCalendarValidationException Invalid(string message) => new("TRAVEL_GEO_INVALID_REQUEST", message);
}
