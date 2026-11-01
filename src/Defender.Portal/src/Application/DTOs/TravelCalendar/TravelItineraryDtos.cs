namespace Defender.Portal.Application.DTOs.TravelCalendar;

public enum StopKind
{
    Home,
    Airport,
    Station,
    Port,
    Hotel,
    City,
    Place,
    Other,
}

public enum TransportMode
{
    Walk,
    Bicycle,
    Car,
    Taxi,
    Bus,
    Transfer,
    Train,
    Metro,
    Tram,
    Flight,
    Ferry,
    Rideshare,
    Other,
}

public enum LegStatus
{
    Idea,
    Planned,
    Booked,
}

public enum RouteSource
{
    FossgisOsrm,
    Transitous,
    GreatCircle,
    Straight,
    Manual,
}

public enum TimelineSegmentKind
{
    Stay,
    Travel,
    Gap,
}

public enum WarningSeverity
{
    Info,
    Warning,
    Error,
}

public enum WarningCode
{
    LegOverlap,
    ArrivalAfterNextDeparture,
    MissingLeg,
    TransferBufferTooShort,
    StopOutsideTripDates,
    MissingTimeZone,
    NegativeDuration,
    OffsetZoneMismatch,
}

public record GeoPointDto(double Lat, double Lng);

public record TravelItineraryDto(
    Guid Id,
    Guid EventId,
    Guid OwnerUserId,
    long Version,
    string? DefaultTimeZoneId,
    IReadOnlyList<ItineraryStopDto> Stops,
    IReadOnlyList<ItineraryLegDto> Legs,
    IReadOnlyList<ItineraryPlaceDto> Places,
    IReadOnlyList<TimelineSegmentDto> Timeline,
    IReadOnlyList<ItineraryWarningDto> Warnings,
    ItineraryTotalsDto Totals,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public record ItineraryStopDto(
    Guid Id,
    int Order,
    string Name,
    StopKind Kind,
    GeoPointDto Location,
    string? Address,
    string? TimeZoneId,
    DateTimeOffset? ArriveAt,
    DateTimeOffset? DepartAt,
    string? Notes,
    string? HotelRef);

public record ItineraryLegDto(
    Guid Id,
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
    RouteSource RouteSource,
    LegStatus Status,
    string? Notes);

public record ItineraryPlaceDto(
    Guid Id,
    string Name,
    GeoPointDto Location,
    string? Category,
    Guid? NearStopId,
    DateTimeOffset? PlannedStart,
    int? PlannedDurationMinutes,
    bool IsMustVisit,
    bool IsVisited,
    string? Url,
    string? Notes);

public record TimelineSegmentDto(
    TimelineSegmentKind Kind,
    DateTimeOffset Start,
    DateTimeOffset End,
    Guid? StopId,
    Guid? LegId,
    string? TimeZoneId);

public record ItineraryWarningDto(
    WarningCode Code,
    WarningSeverity Severity,
    string MessageKey,
    IReadOnlyList<Guid> StopIds,
    IReadOnlyList<Guid> LegIds);

public record ItineraryTotalsDto(
    int TotalDistanceMeters,
    int TransitSeconds,
    int StaySeconds,
    int GapSeconds,
    IReadOnlyList<ModeTotalDto> ByMode,
    IReadOnlyList<CurrencyTotalDto> CostByCurrency);

public record ModeTotalDto(TransportMode Mode, int DistanceMeters, int DurationSeconds, int LegCount);
public record CurrencyTotalDto(string CurrencyCode, decimal Amount);

public record ValidateItineraryResponseDto(
    IReadOnlyList<ItineraryWarningDto> Warnings,
    IReadOnlyList<TimelineSegmentDto> Timeline,
    ItineraryTotalsDto Totals);
