using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Domain.Services;

public static class ItineraryTotalsCalculator
{
    public static ItineraryTotals Calculate(TravelItinerary itinerary, IReadOnlyList<TimelineSegment> timeline)
    {
        var byMode = itinerary.Legs
            .GroupBy(leg => leg.Mode)
            .OrderBy(group => group.Key)
            .Select(group => new ModeTotal(
                group.Key,
                ClampToInt(group.Sum(leg => (long)(leg.DistanceMeters ?? 0))),
                ClampToInt(group.Sum(DurationSecondsOf)),
                group.Count()))
            .ToList();

        var costByCurrency = itinerary.Legs
            .Where(leg => leg.CostAmount is not null && leg.CurrencyCode is not null)
            .GroupBy(leg => leg.CurrencyCode!)
            .OrderBy(group => group.Key, StringComparer.Ordinal)
            .Select(group => new CurrencyTotal(group.Key, group.Sum(leg => leg.CostAmount!.Value)))
            .ToList();

        return new ItineraryTotals(
            ClampToInt(itinerary.Legs.Sum(leg => (long)(leg.DistanceMeters ?? 0))),
            SecondsOf(timeline, TimelineSegmentKind.Travel),
            SecondsOf(timeline, TimelineSegmentKind.Stay),
            SecondsOf(timeline, TimelineSegmentKind.Gap),
            byMode,
            costByCurrency);
    }

    private static int SecondsOf(IReadOnlyList<TimelineSegment> timeline, TimelineSegmentKind kind)
        => ClampToInt(timeline.Where(item => item.Kind == kind).Sum(item => (long)(item.End - item.Start).TotalSeconds));

    private static long DurationSecondsOf(ItineraryLeg leg)
    {
        if (leg.DurationSeconds is { } explicitSeconds)
        {
            return explicitSeconds;
        }

        return leg.DepartAt is { } departAt && leg.ArriveAt is { } arriveAt && arriveAt >= departAt
            ? (long)(arriveAt - departAt).TotalSeconds
            : 0;
    }

    private static int ClampToInt(long value) => (int)Math.Min(value, int.MaxValue);
}
