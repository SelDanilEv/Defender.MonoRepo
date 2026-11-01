using Defender.TravelCalendarService.Application.Geo;
using System.Text.Json.Serialization;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Application.Models.Requests.Itinerary;

public record ReplaceItineraryRequest(
    [property: JsonRequired] long ExpectedVersion,
    string? DefaultTimeZoneId,
    IReadOnlyList<ItineraryStopInput> Stops,
    IReadOnlyList<ItineraryLegInput> Legs,
    IReadOnlyList<ItineraryPlaceInput> Places);

public record ValidateItineraryRequest(
    IReadOnlyList<ItineraryStopInput> Stops,
    IReadOnlyList<ItineraryLegInput> Legs,
    IReadOnlyList<ItineraryPlaceInput> Places);

public record ItineraryStopInput(
    Guid? Id,
    int? Order,
    string Name,
    [property: JsonConverter(typeof(StrictTravelEnumJsonConverter<StopKind>))] StopKind Kind,
    GeoPointDto Location,
    string? Address,
    string? TimeZoneId,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? ArriveAt,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? DepartAt,
    string? Notes,
    string? HotelRef);

public record ItineraryLegInput(
    Guid? Id,
    Guid FromStopId,
    Guid ToStopId,
    [property: JsonConverter(typeof(StrictTravelEnumJsonConverter<TransportMode>))] TransportMode Mode,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? DepartAt,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? ArriveAt,
    string? Carrier,
    string? Number,
    string? BookingRef,
    string? BookingUrl,
    decimal? CostAmount,
    string? CurrencyCode,
    int? DistanceMeters,
    int? DurationSeconds,
    string? Geometry,
    [property: JsonConverter(typeof(StrictNullableTravelEnumJsonConverter<RouteSource>))] RouteSource? RouteSource,
    [property: JsonConverter(typeof(StrictTravelEnumJsonConverter<LegStatus>))] LegStatus Status,
    string? Notes);

public record ItineraryPlaceInput(
    Guid? Id,
    string Name,
    GeoPointDto Location,
    string? Category,
    Guid? NearStopId,
    [property: JsonConverter(typeof(OffsetRequiredNullableDateTimeOffsetConverter))] DateTimeOffset? PlannedStart,
    int? PlannedDurationMinutes,
    bool IsMustVisit,
    bool IsVisited,
    string? Url,
    string? Notes);

public record UpsertStopRequest([property: JsonRequired] long ExpectedVersion, ItineraryStopInput Stop);

public record UpsertLegRequest([property: JsonRequired] long ExpectedVersion, ItineraryLegInput Leg);

public record UpsertPlaceRequest([property: JsonRequired] long ExpectedVersion, ItineraryPlaceInput Place);

public record ReorderStopsRequest([property: JsonRequired] long ExpectedVersion, IReadOnlyList<Guid> StopIds);

public record ComputeLegRouteRequest([property: JsonRequired] long ExpectedVersion);

public record DeleteItineraryItemRequest([property: JsonRequired] long ExpectedVersion);
