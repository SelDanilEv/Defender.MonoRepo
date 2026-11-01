using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Domain.Services;

public static class ItineraryWarningEvaluator
{
    public static TimeSpan TransferBufferFor(TransportMode nextLegMode) => nextLegMode switch
    {
        TransportMode.Flight => TimeSpan.FromMinutes(120),
        TransportMode.Train => TimeSpan.FromMinutes(20),
        TransportMode.Ferry => TimeSpan.FromMinutes(30),
        _ => TimeSpan.FromMinutes(10),
    };

    public static WarningSeverity SeverityOf(WarningCode code) => code switch
    {
        WarningCode.LegOverlap or WarningCode.ArrivalAfterNextDeparture or WarningCode.NegativeDuration => WarningSeverity.Error,
        _ => WarningSeverity.Warning,
    };

    public static string MessageKeyOf(WarningCode code)
    {
        var name = code.ToString();
        return $"travel.warning.{char.ToLowerInvariant(name[0])}{name[1..]}";
    }

    public static IReadOnlyList<ItineraryWarning> Evaluate(TravelItinerary itinerary, DateOnly? tripStartDate, DateOnly? tripEndDate)
    {
        var stops = itinerary.OrderedStops();
        var stopsById = itinerary.Stops.ToDictionary(item => item.Id);
        var warnings = new List<ItineraryWarning>();

        AddLegOverlaps(itinerary, warnings);
        AddArrivalAfterNextDeparture(itinerary, warnings);
        AddMissingLegs(itinerary, stops, warnings);
        AddTransferBufferTooShort(itinerary, warnings);
        AddStopOutsideTripDates(itinerary, stops, tripStartDate, tripEndDate, warnings);
        AddMissingTimeZones(stops, warnings);
        AddNegativeDurations(itinerary, stops, warnings);
        AddOffsetZoneMismatches(itinerary, stops, stopsById, warnings);
        return warnings;
    }

    private static void AddLegOverlaps(TravelItinerary itinerary, List<ItineraryWarning> warnings)
    {
        var timedLegs = itinerary.Legs
            .Where(leg => leg.DepartAt is not null && leg.ArriveAt is not null && leg.ArriveAt >= leg.DepartAt)
            .OrderBy(leg => leg.DepartAt)
            .ToList();

        for (var first = 0; first < timedLegs.Count; first++)
        {
            for (var second = first + 1; second < timedLegs.Count; second++)
            {
                var a = timedLegs[first];
                var b = timedLegs[second];
                if (a.DepartAt < b.ArriveAt && b.DepartAt < a.ArriveAt)
                {
                    warnings.Add(Create(WarningCode.LegOverlap, [], [a.Id, b.Id]));
                }
            }
        }
    }

    private static void AddArrivalAfterNextDeparture(TravelItinerary itinerary, List<ItineraryWarning> warnings)
    {
        foreach (var leg in itinerary.Legs)
        {
            var next = NextLegLeavingArrivalStop(itinerary, leg);
            if (next is not null && leg.ArriveAt > next.DepartAt)
            {
                warnings.Add(Create(WarningCode.ArrivalAfterNextDeparture, [leg.ToStopId], [leg.Id, next.Id]));
            }
        }
    }

    private static void AddMissingLegs(TravelItinerary itinerary, IReadOnlyList<ItineraryStop> stops, List<ItineraryWarning> warnings)
    {
        for (var index = 0; index + 1 < stops.Count; index++)
        {
            var from = stops[index];
            var to = stops[index + 1];
            if (!itinerary.Legs.Any(leg => leg.FromStopId == from.Id && leg.ToStopId == to.Id))
            {
                warnings.Add(Create(WarningCode.MissingLeg, [from.Id, to.Id], []));
            }
        }
    }

    private static void AddTransferBufferTooShort(TravelItinerary itinerary, List<ItineraryWarning> warnings)
    {
        foreach (var leg in itinerary.Legs)
        {
            var next = NextLegLeavingArrivalStop(itinerary, leg);
            if (next is null || leg.ArriveAt is not { } arriveAt || next.DepartAt is not { } departAt)
            {
                continue;
            }

            var buffer = departAt - arriveAt;
            if (buffer >= TimeSpan.Zero && buffer < TransferBufferFor(next.Mode))
            {
                warnings.Add(Create(WarningCode.TransferBufferTooShort, [leg.ToStopId], [leg.Id, next.Id]));
            }
        }
    }

    private static void AddStopOutsideTripDates(
        TravelItinerary itinerary,
        IReadOnlyList<ItineraryStop> stops,
        DateOnly? tripStartDate,
        DateOnly? tripEndDate,
        List<ItineraryWarning> warnings)
    {
        if (tripStartDate is null && tripEndDate is null)
        {
            return;
        }

        foreach (var stop in stops)
        {
            var zone = ItineraryTimeZones.TryResolve(stop.TimeZoneId) ?? ItineraryTimeZones.TryResolve(itinerary.DefaultTimeZoneId);
            var isOutside = new[] { stop.ArriveAt, stop.DepartAt }
                .Where(time => time is not null)
                .Select(time => LocalDateOf(time!.Value, zone))
                .Any(date => date < tripStartDate || date > tripEndDate);
            if (isOutside)
            {
                warnings.Add(Create(WarningCode.StopOutsideTripDates, [stop.Id], []));
            }
        }
    }

    private static void AddMissingTimeZones(IReadOnlyList<ItineraryStop> stops, List<ItineraryWarning> warnings)
    {
        foreach (var stop in stops.Where(item => string.IsNullOrWhiteSpace(item.TimeZoneId)))
        {
            warnings.Add(Create(WarningCode.MissingTimeZone, [stop.Id], []));
        }
    }

    private static void AddNegativeDurations(TravelItinerary itinerary, IReadOnlyList<ItineraryStop> stops, List<ItineraryWarning> warnings)
    {
        foreach (var leg in itinerary.Legs.Where(item => item.ArriveAt < item.DepartAt))
        {
            warnings.Add(Create(WarningCode.NegativeDuration, [], [leg.Id]));
        }

        foreach (var stop in stops.Where(item => item.DepartAt < item.ArriveAt))
        {
            warnings.Add(Create(WarningCode.NegativeDuration, [stop.Id], []));
        }
    }

    private static void AddOffsetZoneMismatches(
        TravelItinerary itinerary,
        IReadOnlyList<ItineraryStop> stops,
        Dictionary<Guid, ItineraryStop> stopsById,
        List<ItineraryWarning> warnings)
    {
        foreach (var stop in stops)
        {
            var zone = ItineraryTimeZones.TryResolve(stop.TimeZoneId);
            if (HasMismatch(stop.ArriveAt, zone) || HasMismatch(stop.DepartAt, zone))
            {
                warnings.Add(Create(WarningCode.OffsetZoneMismatch, [stop.Id], []));
            }
        }

        foreach (var leg in itinerary.Legs)
        {
            var fromZone = ItineraryTimeZones.TryResolve(stopsById.GetValueOrDefault(leg.FromStopId)?.TimeZoneId);
            var toZone = ItineraryTimeZones.TryResolve(stopsById.GetValueOrDefault(leg.ToStopId)?.TimeZoneId);
            if (HasMismatch(leg.DepartAt, fromZone) || HasMismatch(leg.ArriveAt, toZone))
            {
                warnings.Add(Create(WarningCode.OffsetZoneMismatch, [leg.FromStopId, leg.ToStopId], [leg.Id]));
            }
        }
    }

    private static bool HasMismatch(DateTimeOffset? time, TimeZoneInfo? zone)
        => time is { } value && zone is not null && zone.GetUtcOffset(value) != value.Offset;

    private static DateOnly LocalDateOf(DateTimeOffset time, TimeZoneInfo? zone)
        => DateOnly.FromDateTime(zone is null ? time.DateTime : TimeZoneInfo.ConvertTime(time, zone).DateTime);

    private static ItineraryLeg? NextLegLeavingArrivalStop(TravelItinerary itinerary, ItineraryLeg leg)
    {
        var reference = leg.DepartAt ?? leg.ArriveAt;
        if (leg.ArriveAt is null || reference is null)
        {
            return null;
        }

        return itinerary.Legs
            .Where(candidate => candidate.Id != leg.Id && candidate.FromStopId == leg.ToStopId && candidate.DepartAt > reference)
            .OrderBy(candidate => candidate.DepartAt)
            .FirstOrDefault();
    }

    private static ItineraryWarning Create(WarningCode code, IReadOnlyList<Guid> stopIds, IReadOnlyList<Guid> legIds)
        => new(code, SeverityOf(code), MessageKeyOf(code), stopIds, legIds);
}
