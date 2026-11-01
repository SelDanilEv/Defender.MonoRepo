using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Services;
using Defender.TravelCalendarService.Domain.ValueObjects;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ItineraryTestData;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class ItineraryWarningEvaluatorTests
{
    private static readonly Guid A = Id(1);
    private static readonly Guid B = Id(2);
    private static readonly Guid C = Id(3);

    private static IReadOnlyList<ItineraryWarning> Evaluate(TravelItinerary itinerary, DateOnly? start = null, DateOnly? end = null)
        => ItineraryWarningEvaluator.Evaluate(itinerary, start, end);

    private static List<ItineraryWarning> Of(IReadOnlyList<ItineraryWarning> warnings, WarningCode code)
        => warnings.Where(item => item.Code == code).ToList();

    private static TravelItinerary ThreeStops(params ItineraryLegDraft[] legs)
        => With([Stop(A, "A"), Stop(B, "B"), Stop(C, "C")], legs);

    [Fact]
    public void Evaluate_WhenLegIntervalsIntersect_ReportsLegOverlapError()
    {
        var itinerary = ThreeStops(
            Leg(A, B, departAt: "2026-12-10T10:00:00+01:00", arriveAt: "2026-12-10T12:00:00+01:00", id: Id(11)),
            Leg(B, C, departAt: "2026-12-10T11:00:00+01:00", arriveAt: "2026-12-10T13:00:00+01:00", id: Id(12)));

        var overlap = Assert.Single(Of(Evaluate(itinerary), WarningCode.LegOverlap));

        Assert.Equal(WarningSeverity.Error, overlap.Severity);
        Assert.Equal([Id(11), Id(12)], overlap.LegIds);
    }

    [Fact]
    public void Evaluate_WhenLegsOnlyTouchAtEndpoint_DoesNotReportLegOverlap()
    {
        var itinerary = ThreeStops(
            Leg(A, B, departAt: "2026-12-10T10:00:00+01:00", arriveAt: "2026-12-10T12:00:00+01:00"),
            Leg(B, C, departAt: "2026-12-10T12:00:00+01:00", arriveAt: "2026-12-10T13:00:00+01:00"));

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.LegOverlap));
    }

    [Fact]
    public void Evaluate_WhenArrivalIsLaterThanNextDeparture_ReportsArrivalAfterNextDepartureErrorWithoutOverlap()
    {
        var itinerary = ThreeStops(
            Leg(A, B, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T10:30:00+01:00", id: Id(11)),
            Leg(B, C, departAt: "2026-12-10T10:00:00+01:00", id: Id(12)));

        var warnings = Evaluate(itinerary);

        var warning = Assert.Single(Of(warnings, WarningCode.ArrivalAfterNextDeparture));
        Assert.Equal(WarningSeverity.Error, warning.Severity);
        Assert.Equal([B], warning.StopIds);
        Assert.Empty(Of(warnings, WarningCode.LegOverlap));
    }

    [Fact]
    public void Evaluate_WhenArrivalIsBeforeNextDeparture_DoesNotReportArrivalAfterNextDeparture()
    {
        var itinerary = ThreeStops(
            Leg(A, B, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T10:30:00+01:00"),
            Leg(B, C, departAt: "2026-12-10T11:00:00+01:00"));

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.ArrivalAfterNextDeparture));
    }

    [Fact]
    public void Evaluate_WhenAdjacentStopsHaveNoLeg_ReportsMissingLegWarning()
    {
        var itinerary = ThreeStops(Leg(A, B));

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.MissingLeg));

        Assert.Equal(WarningSeverity.Warning, warning.Severity);
        Assert.Equal([B, C], warning.StopIds);
    }

    [Fact]
    public void Evaluate_WhenEveryAdjacentPairHasLeg_DoesNotReportMissingLeg()
    {
        var itinerary = ThreeStops(Leg(A, B), Leg(B, C));

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.MissingLeg));
    }

    [Fact]
    public void Evaluate_WhenOnlyReverseDirectionLegExists_ReportsMissingLeg()
    {
        var itinerary = With([Stop(A, "A"), Stop(B, "B")], [Leg(B, A)]);

        Assert.Single(Of(Evaluate(itinerary), WarningCode.MissingLeg));
    }

    [Fact]
    public void Evaluate_WhenStopsAreReordered_UsesOrderForMissingLeg()
    {
        var itinerary = With([Stop(A, "A", order: 2), Stop(B, "B", order: 0), Stop(C, "C", order: 1)], [Leg(B, C), Leg(C, A)]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.MissingLeg));
    }

    [Theory]
    [InlineData(TransportMode.Flight, 119, true)]
    [InlineData(TransportMode.Flight, 120, false)]
    [InlineData(TransportMode.Train, 19, true)]
    [InlineData(TransportMode.Train, 20, false)]
    [InlineData(TransportMode.Ferry, 29, true)]
    [InlineData(TransportMode.Ferry, 30, false)]
    [InlineData(TransportMode.Bus, 9, true)]
    [InlineData(TransportMode.Bus, 10, false)]
    [InlineData(TransportMode.Taxi, 9, true)]
    [InlineData(TransportMode.Metro, 10, false)]
    public void Evaluate_WhenBufferAroundThreshold_FollowsNextLegModeThreshold(TransportMode nextMode, int bufferMinutes, bool expectWarning)
    {
        var arrival = At("2026-12-10T10:00:00+01:00");
        var itinerary = ThreeStops(
            Leg(A, B, TransportMode.Bus, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T10:00:00+01:00", id: Id(11)),
            Leg(B, C, nextMode, departAt: arrival.AddMinutes(bufferMinutes).ToString("O"), id: Id(12)));

        var warnings = Of(Evaluate(itinerary), WarningCode.TransferBufferTooShort);

        Assert.Equal(expectWarning, warnings.Count == 1);
        if (expectWarning)
        {
            Assert.Equal(WarningSeverity.Warning, warnings[0].Severity);
            Assert.Equal([Id(11), Id(12)], warnings[0].LegIds);
        }
    }

    [Fact]
    public void Evaluate_WhenArrivingByFlightAndLeavingByBus_UsesTheNextLegModeNotTheArrivingMode()
    {
        var itinerary = ThreeStops(
            Leg(A, B, TransportMode.Flight, departAt: "2026-12-10T06:00:00+01:00", arriveAt: "2026-12-10T10:00:00+01:00"),
            Leg(B, C, TransportMode.Bus, departAt: "2026-12-10T10:10:00+01:00"));

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.TransferBufferTooShort));
    }

    [Fact]
    public void TransferBufferFor_WhenModeIsAnyOtherMode_ReturnsTenMinutes()
    {
        var otherModes = Enum.GetValues<TransportMode>().Except([TransportMode.Flight, TransportMode.Train, TransportMode.Ferry]);

        Assert.All(otherModes, mode => Assert.Equal(TimeSpan.FromMinutes(10), ItineraryWarningEvaluator.TransferBufferFor(mode)));
    }

    [Fact]
    public void Evaluate_WhenStopLocalDateIsAfterTripEnd_ReportsStopOutsideTripDates()
    {
        var itinerary = With([Stop(A, "A", Tbilisi, arriveAt: "2026-12-15T01:00:00+04:00")]);

        var warning = Assert.Single(Of(Evaluate(itinerary, new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 14)), WarningCode.StopOutsideTripDates));

        Assert.Equal(WarningSeverity.Warning, warning.Severity);
        Assert.Equal([A], warning.StopIds);
    }

    [Fact]
    public void Evaluate_WhenStopLocalDateIsBeforeTripStart_ReportsStopOutsideTripDates()
    {
        var itinerary = With([Stop(A, "A", Warsaw, departAt: "2026-12-09T23:00:00+01:00")]);

        Assert.Single(Of(Evaluate(itinerary, new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 14)), WarningCode.StopOutsideTripDates));
    }

    [Fact]
    public void Evaluate_WhenUtcInstantFallsOnTripEndButLocalDateDoesNot_UsesStopZoneForLocalDate()
    {
        var itinerary = With([Stop(A, "A", Tbilisi, arriveAt: "2026-12-14T22:30:00+00:00")]);

        Assert.Single(Of(Evaluate(itinerary, new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 14)), WarningCode.StopOutsideTripDates));
    }

    [Fact]
    public void Evaluate_WhenStopLocalDatesAreInsideTripDates_DoesNotReportStopOutsideTripDates()
    {
        var itinerary = With([Stop(A, "A", Tbilisi, arriveAt: "2026-12-10T00:30:00+04:00", departAt: "2026-12-14T23:30:00+04:00")]);

        Assert.Empty(Of(Evaluate(itinerary, new DateOnly(2026, 12, 10), new DateOnly(2026, 12, 14)), WarningCode.StopOutsideTripDates));
    }

    [Fact]
    public void Evaluate_WhenTripDatesAreUnknown_DoesNotReportStopOutsideTripDates()
    {
        var itinerary = With([Stop(A, "A", Warsaw, arriveAt: "2030-01-01T10:00:00+01:00")]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.StopOutsideTripDates));
    }

    [Fact]
    public void Evaluate_WhenStopHasNoTimeZone_ReportsMissingTimeZone()
    {
        var itinerary = With([Stop(A, "A", timeZoneId: null), Stop(B, "B")]);

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.MissingTimeZone));

        Assert.Equal(WarningSeverity.Warning, warning.Severity);
        Assert.Equal([A], warning.StopIds);
    }

    [Fact]
    public void Evaluate_WhenEveryStopHasTimeZone_DoesNotReportMissingTimeZone()
    {
        var itinerary = With([Stop(A, "A"), Stop(B, "B", Tbilisi)]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.MissingTimeZone));
    }

    [Fact]
    public void Evaluate_WhenLegArrivesBeforeItDeparts_ReportsNegativeDurationError()
    {
        var itinerary = With([Stop(A, "A"), Stop(B, "B")], [Leg(A, B, departAt: "2026-12-10T10:00:00+01:00", arriveAt: "2026-12-10T09:00:00+01:00", id: Id(11))]);

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.NegativeDuration));

        Assert.Equal(WarningSeverity.Error, warning.Severity);
        Assert.Equal([Id(11)], warning.LegIds);
    }

    [Fact]
    public void Evaluate_WhenStopDepartsBeforeItArrives_ReportsNegativeDurationError()
    {
        var itinerary = With([Stop(A, "A", arriveAt: "2026-12-10T10:00:00+01:00", departAt: "2026-12-10T09:00:00+01:00")]);

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.NegativeDuration));

        Assert.Equal([A], warning.StopIds);
    }

    [Fact]
    public void Evaluate_WhenDurationsAreNonNegative_DoesNotReportNegativeDuration()
    {
        var itinerary = With(
            [Stop(A, "A", arriveAt: "2026-12-10T08:00:00+01:00", departAt: "2026-12-10T09:00:00+01:00"), Stop(B, "B")],
            [Leg(A, B, departAt: "2026-12-10T09:00:00+01:00", arriveAt: "2026-12-10T09:00:00+01:00")]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.NegativeDuration));
    }

    [Fact]
    public void Evaluate_WhenStopTimeOffsetDiffersFromZoneOffset_ReportsOffsetZoneMismatch()
    {
        var itinerary = With([Stop(A, "A", Warsaw, arriveAt: "2026-12-10T10:00:00+04:00")]);

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));

        Assert.Equal(WarningSeverity.Warning, warning.Severity);
        Assert.Equal([A], warning.StopIds);
    }

    [Fact]
    public void Evaluate_WhenOffsetMatchesZoneAtThatInstant_DoesNotReportOffsetZoneMismatch()
    {
        var itinerary = With([Stop(A, "A", Warsaw, arriveAt: "2026-07-10T10:00:00+02:00", departAt: "2026-12-10T10:00:00+01:00")]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));
    }

    [Fact]
    public void Evaluate_WhenSummerTimeUsesWinterOffset_ReportsOffsetZoneMismatch()
    {
        var itinerary = With([Stop(A, "A", Warsaw, arriveAt: "2026-07-10T10:00:00+01:00")]);

        Assert.Single(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));
    }

    [Fact]
    public void Evaluate_WhenFlightUsesFromZoneForDepartureAndToZoneForArrival_DoesNotReportOffsetZoneMismatch()
    {
        var itinerary = With(
            [Stop(A, "WAW", Warsaw), Stop(B, "KUT", Tbilisi)],
            [Leg(A, B, TransportMode.Flight, departAt: "2026-12-10T07:55:00+01:00", arriveAt: "2026-12-10T14:40:00+04:00")]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));
    }

    [Theory]
    [InlineData("2026-12-10T07:55:00+04:00", "2026-12-10T14:40:00+04:00")]
    [InlineData("2026-12-10T07:55:00+01:00", "2026-12-10T11:40:00+01:00")]
    public void Evaluate_WhenLegTimeOffsetUsesTheWrongStopZone_ReportsOffsetZoneMismatch(string departAt, string arriveAt)
    {
        var itinerary = With(
            [Stop(A, "WAW", Warsaw), Stop(B, "KUT", Tbilisi)],
            [Leg(A, B, TransportMode.Flight, departAt: departAt, arriveAt: arriveAt, id: Id(11))]);

        var warning = Assert.Single(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));

        Assert.Equal([Id(11)], warning.LegIds);
    }

    [Fact]
    public void Evaluate_WhenStopHasNoZone_DoesNotReportOffsetZoneMismatch()
    {
        var itinerary = With([Stop(A, "A", timeZoneId: null, arriveAt: "2026-12-10T10:00:00+04:00")]);

        Assert.Empty(Of(Evaluate(itinerary), WarningCode.OffsetZoneMismatch));
    }

    [Theory]
    [InlineData(WarningCode.LegOverlap, WarningSeverity.Error, "travel.warning.legOverlap")]
    [InlineData(WarningCode.ArrivalAfterNextDeparture, WarningSeverity.Error, "travel.warning.arrivalAfterNextDeparture")]
    [InlineData(WarningCode.MissingLeg, WarningSeverity.Warning, "travel.warning.missingLeg")]
    [InlineData(WarningCode.TransferBufferTooShort, WarningSeverity.Warning, "travel.warning.transferBufferTooShort")]
    [InlineData(WarningCode.StopOutsideTripDates, WarningSeverity.Warning, "travel.warning.stopOutsideTripDates")]
    [InlineData(WarningCode.MissingTimeZone, WarningSeverity.Warning, "travel.warning.missingTimeZone")]
    [InlineData(WarningCode.NegativeDuration, WarningSeverity.Error, "travel.warning.negativeDuration")]
    [InlineData(WarningCode.OffsetZoneMismatch, WarningSeverity.Warning, "travel.warning.offsetZoneMismatch")]
    public void SeverityAndMessageKey_WhenCodeIsGiven_FollowTheContract(WarningCode code, WarningSeverity severity, string messageKey)
    {
        Assert.Equal(severity, ItineraryWarningEvaluator.SeverityOf(code));
        Assert.Equal(messageKey, ItineraryWarningEvaluator.MessageKeyOf(code));
    }

    [Fact]
    public void Evaluate_WhenWarningIsProduced_FillsSeverityAndMessageKey()
    {
        var itinerary = With([Stop(A, "A", timeZoneId: null)]);

        var warning = Assert.Single(Evaluate(itinerary));

        Assert.Equal("travel.warning.missingTimeZone", warning.MessageKey);
        Assert.Equal(WarningSeverity.Warning, warning.Severity);
    }
}
