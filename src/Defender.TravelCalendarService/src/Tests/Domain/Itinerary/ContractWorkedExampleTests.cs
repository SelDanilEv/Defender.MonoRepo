using Defender.TravelCalendarService.Domain.Enums;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ContractWorkedExample;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class ContractWorkedExampleTests
{
    [Fact]
    public void Replace_WhenGivenWorkedExample_AcceptsItAtVersionOne()
    {
        var itinerary = Build();

        Assert.Equal(1, itinerary.Version);
        Assert.Equal((4, 3, 2), (itinerary.Stops.Count, itinerary.Legs.Count, itinerary.Places.Count));
    }

    [Fact]
    public void Analyze_WhenGivenWorkedExampleAndEventDates_ReturnsNoWarningsAtAll()
    {
        var analysis = Build().Analyze(EventStart, EventEnd);

        Assert.Empty(analysis.Warnings);
        Assert.DoesNotContain(analysis.Warnings, item => item.Severity == WarningSeverity.Error);
    }

    [Fact]
    public void Analyze_WhenGivenWorkedExampleAndEventDatesDiffer_OnlyReportsStopOutsideTripDates()
    {
        var analysis = Build().Analyze(new DateOnly(2026, 12, 11), new DateOnly(2026, 12, 13));

        Assert.NotEmpty(analysis.Warnings);
        Assert.All(analysis.Warnings, warning => Assert.Equal(WarningCode.StopOutsideTripDates, warning.Code));
    }

    [Fact]
    public void Analyze_WhenGivenWorkedExample_BuildsContiguousTimelineWithoutGaps()
    {
        var timeline = Build().Analyze(EventStart, EventEnd).Timeline;

        Assert.Equal(
            [
                TimelineSegmentKind.Travel, TimelineSegmentKind.Stay, TimelineSegmentKind.Travel,
                TimelineSegmentKind.Stay, TimelineSegmentKind.Travel, TimelineSegmentKind.Stay,
            ],
            timeline.Select(item => item.Kind));
        for (var index = 1; index < timeline.Count; index++)
        {
            Assert.Equal(timeline[index - 1].End, timeline[index].Start);
        }
    }

    [Fact]
    public void Analyze_WhenGivenWorkedExample_HasAirportBufferOf140Minutes()
    {
        var itinerary = Build();
        var arrival = itinerary.Legs.Single(item => item.Id == TaxiLeg).ArriveAt!.Value;
        var flightDeparture = itinerary.Legs.Single(item => item.Id == FlightLeg).DepartAt!.Value;

        Assert.Equal(TimeSpan.FromMinutes(140), flightDeparture - arrival);
    }

    [Fact]
    public void Analyze_WhenGivenWorkedExample_ComputesTotals()
    {
        var totals = Build().Analyze(EventStart, EventEnd).Totals;

        Assert.Equal((2100 + 13500 + 14400, 0), (totals.TransitSeconds, totals.GapSeconds));
        Assert.Equal(3, totals.ByMode.Count);
        Assert.Equal(["GEL", "PLN"], totals.CostByCurrency.Select(item => item.CurrencyCode));
        Assert.Equal(60m, totals.CostByCurrency[0].Amount);
        Assert.Equal(329.90m, totals.CostByCurrency[1].Amount);
    }
}
