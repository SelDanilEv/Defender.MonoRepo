using System.Text.Json.Serialization;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;

namespace Defender.TravelCalendarService.Application.Geo;

public record GeoPointDto(double Lat, double Lng);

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

public record GeoSearchRequest(
    string Query,
    double? Lat,
    double? Lon,
    int Limit = 5,
    string Lang = "en",
    bool Autocomplete = false);
