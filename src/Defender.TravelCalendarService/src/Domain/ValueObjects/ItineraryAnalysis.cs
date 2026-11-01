using Defender.TravelCalendarService.Domain.Enums;

namespace Defender.TravelCalendarService.Domain.ValueObjects;

public record TimelineSegment(
    TimelineSegmentKind Kind,
    DateTimeOffset Start,
    DateTimeOffset End,
    Guid? StopId,
    Guid? LegId,
    string? TimeZoneId);

public record ItineraryWarning(
    WarningCode Code,
    WarningSeverity Severity,
    string MessageKey,
    IReadOnlyList<Guid> StopIds,
    IReadOnlyList<Guid> LegIds);

public record ModeTotal(TransportMode Mode, int DistanceMeters, int DurationSeconds, int LegCount);

public record CurrencyTotal(string CurrencyCode, decimal Amount);

public record ItineraryTotals(
    int TotalDistanceMeters,
    int TransitSeconds,
    int StaySeconds,
    int GapSeconds,
    IReadOnlyList<ModeTotal> ByMode,
    IReadOnlyList<CurrencyTotal> CostByCurrency);

public record ItineraryAnalysis(
    IReadOnlyList<TimelineSegment> Timeline,
    IReadOnlyList<ItineraryWarning> Warnings,
    ItineraryTotals Totals);
