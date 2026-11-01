using System.Text.Json.Serialization;
using Defender.Portal.Application.Models.ApiRequests.TravelCalendar;

namespace Defender.Portal.Application.DTOs.TravelCalendar;

public record GeoSearchResultDto(
    string Name,
    string? Label,
    GeoPointDto Location,
    string? Country,
    string? City,
    string? Street,
    string? HouseNumber,
    string? Kind,
    StopKind SuggestedKind,
    string? TimeZoneId,
    string Source);

public record RoutePreviewRequest(
    [property: JsonConverter(typeof(StrictTravelEnumJsonConverter<TransportMode>))] TransportMode Mode,
    IReadOnlyList<GeoPointDto> Points,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? DepartAt);

public record RoutePreviewResponse(
    RouteSource RouteSource,
    int DistanceMeters,
    int DurationSeconds,
    string Geometry,
    bool IsApproximation,
    string? Notice);
