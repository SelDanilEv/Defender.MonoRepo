using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Domain.Entities;

public record ItineraryStopDraft(
    Guid? Id,
    int? Order,
    string Name,
    StopKind Kind,
    GeoPoint Location,
    string? Address,
    string? TimeZoneId,
    DateTimeOffset? ArriveAt,
    DateTimeOffset? DepartAt,
    string? Notes,
    string? HotelRef);

public record ItineraryLegDraft(
    Guid? Id,
    Guid FromStopId,
    Guid ToStopId,
    TransportMode Mode,
    DateTimeOffset? DepartAt,
    DateTimeOffset? ArriveAt,
    string? Carrier,
    string? Number,
    string? BookingRef,
    string? BookingUrl,
    decimal? CostAmount,
    string? CurrencyCode,
    int? DistanceMeters,
    int? DurationSeconds,
    string? Geometry,
    RouteSource? RouteSource,
    LegStatus Status,
    string? Notes);

public record ItineraryPlaceDraft(
    Guid? Id,
    string Name,
    GeoPoint Location,
    string? Category,
    Guid? NearStopId,
    DateTimeOffset? PlannedStart,
    int? PlannedDurationMinutes,
    bool IsMustVisit,
    bool IsVisited,
    string? Url,
    string? Notes);
