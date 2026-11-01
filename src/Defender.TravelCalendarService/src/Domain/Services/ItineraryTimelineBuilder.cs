using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Domain.Services;

public static class ItineraryTimelineBuilder
{
    public static IReadOnlyList<TimelineSegment> Build(TravelItinerary itinerary)
    {
        var stopsById = itinerary.Stops.ToDictionary(item => item.Id);
        var segments = new List<TimelineSegment>();

        foreach (var stop in itinerary.OrderedStops())
        {
            if (stop.ArriveAt is { } arriveAt && stop.DepartAt is { } departAt && departAt >= arriveAt)
            {
                segments.Add(new TimelineSegment(TimelineSegmentKind.Stay, arriveAt, departAt, stop.Id, null, stop.TimeZoneId));
            }
        }

        foreach (var leg in itinerary.Legs)
        {
            if (leg.DepartAt is { } departAt && leg.ArriveAt is { } arriveAt && arriveAt >= departAt)
            {
                var fromZoneId = stopsById.GetValueOrDefault(leg.FromStopId)?.TimeZoneId;
                segments.Add(new TimelineSegment(TimelineSegmentKind.Travel, departAt, arriveAt, null, leg.Id, fromZoneId));
            }
        }

        var ordered = segments.OrderBy(item => item.Start).ThenBy(item => item.End).ToList();
        return InsertGaps(ordered);
    }

    private static List<TimelineSegment> InsertGaps(List<TimelineSegment> ordered)
    {
        var result = new List<TimelineSegment>();
        DateTimeOffset? coveredUntil = null;

        foreach (var segment in ordered)
        {
            if (coveredUntil is { } covered && segment.Start > covered)
            {
                result.Add(new TimelineSegment(TimelineSegmentKind.Gap, covered, segment.Start, null, null, null));
            }

            result.Add(segment);
            coveredUntil = coveredUntil is { } current && current > segment.End ? current : segment.End;
        }

        return result;
    }
}
