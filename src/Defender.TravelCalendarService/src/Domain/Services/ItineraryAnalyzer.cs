using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.ValueObjects;

namespace Defender.TravelCalendarService.Domain.Services;

public static class ItineraryAnalyzer
{
    public static ItineraryAnalysis Analyze(TravelItinerary itinerary, DateOnly? tripStartDate, DateOnly? tripEndDate)
    {
        var timeline = ItineraryTimelineBuilder.Build(itinerary);
        var warnings = ItineraryWarningEvaluator.Evaluate(itinerary, tripStartDate, tripEndDate);
        var totals = ItineraryTotalsCalculator.Calculate(itinerary, timeline);
        return new ItineraryAnalysis(timeline, warnings, totals);
    }
}
