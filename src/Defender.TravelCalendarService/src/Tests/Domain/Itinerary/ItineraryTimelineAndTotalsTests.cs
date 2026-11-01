using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Services;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ItineraryTestData;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class ItineraryTimelineAndTotalsTests
{
    private static readonly Guid A = Id(1);
    private static readonly Guid B = Id(2);
    private static readonly Guid C = Id(3);

    [Fact]
    public void Build_WhenStopHasBothTimes_CreatesStaySegment()
    {
        var itinerary = With([Stop(A, "A", arriveAt: "2026-12-10T08:00:00+01:00", departAt: "2026-12-10T10:00:00+01:00")]);

        var segment = Assert.Single(ItineraryTimelineBuilder.Build(itinerary));

        Assert.Equal(TimelineSegmentKind.Stay, segment.Kind);
        Assert.Equal(A, segment.StopId);
        Assert.Equal(Warsaw, segment.TimeZoneId);
    }

    [Fact]
    public void Build_WhenStopHasOnlyOneTime_CreatesNoSegment()
    {
        var itinerary = With([Stop(A, "A", arriveAt: "2026-12-10T08:00:00+01:00")]);

        Assert.Empty(ItineraryTimelineBuilder.Build(itinerary));
    }

    [Fact]
    public void Build_WhenSegmentsLeaveUncoveredInterval_InsertsGapSegment()
    {
        var itinerary = With(
            [Stop(A, "A"), Stop(B, "B", arriveAt: "2026-12-10T12:00:00+01:00", departAt: "2026-12-10T13:00:00+01:00")],
            [Leg(A, B, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T10:00:00+01:00", id: Id(11))]);

        var timeline = ItineraryTimelineBuilder.Build(itinerary);

        Assert.Equal([TimelineSegmentKind.Travel, TimelineSegmentKind.Gap, TimelineSegmentKind.Stay], timeline.Select(item => item.Kind));
        var gap = timeline[1];
        Assert.Equal(At("2026-12-10T10:00:00+01:00"), gap.Start);
        Assert.Equal(At("2026-12-10T12:00:00+01:00"), gap.End);
        Assert.Null(gap.StopId);
        Assert.Null(gap.LegId);
    }

    [Fact]
    public void Build_WhenSegmentsOverlap_InsertsNoGap()
    {
        var itinerary = With(
            [Stop(A, "A", arriveAt: "2026-12-10T08:00:00+01:00", departAt: "2026-12-10T12:00:00+01:00"), Stop(B, "B")],
            [Leg(A, B, departAt: "2026-12-10T10:00:00+01:00", arriveAt: "2026-12-10T11:00:00+01:00")]);

        Assert.DoesNotContain(ItineraryTimelineBuilder.Build(itinerary), item => item.Kind == TimelineSegmentKind.Gap);
    }

    [Fact]
    public void Build_WhenLegSpansWarsawToTbilisi_UsesFromStopZoneAndInstantDuration()
    {
        var itinerary = With(
            [Stop(A, "WAW", Warsaw), Stop(B, "KUT", Tbilisi)],
            [Leg(A, B, TransportMode.Flight, departAt: "2026-12-10T07:55:00+01:00", arriveAt: "2026-12-10T14:40:00+04:00")]);

        var travel = Assert.Single(ItineraryTimelineBuilder.Build(itinerary));
        var totals = ItineraryTotalsCalculator.Calculate(itinerary, [travel]);

        Assert.Equal(Warsaw, travel.TimeZoneId);
        Assert.Equal(TimeSpan.FromMinutes(225), travel.End - travel.Start);
        Assert.Equal(13500, totals.TransitSeconds);
    }

    [Fact]
    public void Calculate_WhenLegsHaveDistanceCostAndMode_SumsTotals()
    {
        var itinerary = With(
            [Stop(A, "A", arriveAt: "2026-12-10T08:00:00+01:00", departAt: "2026-12-10T09:00:00+01:00"), Stop(B, "B"), Stop(C, "C")],
            [
                Leg(A, B, TransportMode.Bus, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T10:00:00+01:00", costAmount: 10m, currencyCode: "PLN", distanceMeters: 1000, durationSeconds: 3000),
                Leg(B, C, TransportMode.Bus, departAt: "2026-12-10T10:30:00+01:00", arriveAt: "2026-12-10T11:30:00+01:00", costAmount: 5.5m, currencyCode: "PLN", distanceMeters: 500),
                Leg(C, A, TransportMode.Train, costAmount: 20m, currencyCode: "EUR", distanceMeters: 200),
            ]);
        var timeline = ItineraryTimelineBuilder.Build(itinerary);

        var totals = ItineraryTotalsCalculator.Calculate(itinerary, timeline);

        Assert.Equal(1700, totals.TotalDistanceMeters);
        Assert.Equal(7200, totals.TransitSeconds);
        Assert.Equal(3600, totals.StaySeconds);
        Assert.Equal(1800, totals.GapSeconds);
        var bus = Assert.Single(totals.ByMode, item => item.Mode == TransportMode.Bus);
        Assert.Equal((1500, 6600, 2), (bus.DistanceMeters, bus.DurationSeconds, bus.LegCount));
        var train = Assert.Single(totals.ByMode, item => item.Mode == TransportMode.Train);
        Assert.Equal((200, 0, 1), (train.DistanceMeters, train.DurationSeconds, train.LegCount));
        Assert.Equal(["EUR", "PLN"], totals.CostByCurrency.Select(item => item.CurrencyCode));
        Assert.Equal(20m, totals.CostByCurrency[0].Amount);
        Assert.Equal(15.5m, totals.CostByCurrency[1].Amount);
    }

    [Fact]
    public void Analyze_WhenItineraryIsEmpty_ReturnsEmptyResults()
    {
        var analysis = Empty().Analyze(null, null);

        Assert.Empty(analysis.Timeline);
        Assert.Empty(analysis.Warnings);
        Assert.Equal(0, analysis.Totals.TotalDistanceMeters);
        Assert.Empty(analysis.Totals.ByMode);
        Assert.Empty(analysis.Totals.CostByCurrency);
    }
}
