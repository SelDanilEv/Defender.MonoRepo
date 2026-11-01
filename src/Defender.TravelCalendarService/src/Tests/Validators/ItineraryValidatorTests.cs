using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Application.Validators.Itinerary;
using Defender.TravelCalendarService.Domain.Enums;
using static Defender.TravelCalendarService.Tests.Services.Itinerary.ItineraryServiceFixture;

namespace Defender.TravelCalendarService.Tests.Validators;

public class ItineraryValidatorTests
{
    private static readonly ItineraryLegInputValidator LegValidator = new();
    private static readonly ItineraryStopInputValidator StopValidator = new();
    private static readonly ItineraryPlaceInputValidator PlaceValidator = new();

    private static ItineraryLegInput ValidLeg() => LegInput(null, StopA, StopB);

    [Fact]
    public void Validate_WhenGeoPointIsInRange_Passes()
    {
        Assert.True(new GeoPointDtoValidator().Validate(new GeoPointDto(90, -180)).IsValid);
    }

    [Theory]
    [InlineData(90.1, 0)]
    [InlineData(-90.1, 0)]
    [InlineData(0, 180.1)]
    [InlineData(0, -180.1)]
    [InlineData(double.NaN, 0)]
    [InlineData(0, double.PositiveInfinity)]
    public void Validate_WhenGeoPointIsOutOfRange_Fails(double lat, double lng)
    {
        Assert.False(new GeoPointDtoValidator().Validate(new GeoPointDto(lat, lng)).IsValid);
    }

    [Fact]
    public void Validate_WhenStopIsValid_Passes()
    {
        Assert.True(StopValidator.Validate(StopInput(StopA, "Home")).IsValid);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Validate_WhenStopNameIsBlank_Fails(string name)
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, name)).IsValid);
    }

    [Fact]
    public void Validate_WhenStopNameIsTooLong_Fails()
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, new string('a', 201))).IsValid);
    }

    [Fact]
    public void Validate_WhenStopNameHasMaxLength_Passes()
    {
        Assert.True(StopValidator.Validate(StopInput(StopA, new string('a', 200))).IsValid);
    }

    [Fact]
    public void Validate_WhenStopTimeZoneIsUnknown_Fails()
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { TimeZoneId = "Mars/Olympus" }).IsValid);
    }

    [Fact]
    public void Validate_WhenStopTimeZoneIsMissing_Passes()
    {
        Assert.True(StopValidator.Validate(StopInput(StopA, "Home") with { TimeZoneId = null }).IsValid);
    }

    [Fact]
    public void Validate_WhenStopKindIsNotDefined_Fails()
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { Kind = (StopKind)99 }).IsValid);
    }

    [Fact]
    public void Validate_WhenStopTextFieldsAreTooLong_Fails()
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { Notes = new string('n', 4001) }).IsValid);
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { Address = new string('a', 301) }).IsValid);
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { HotelRef = new string('h', 101) }).IsValid);
    }

    [Fact]
    public void Validate_WhenStopLocationIsInvalid_Fails()
    {
        Assert.False(StopValidator.Validate(StopInput(StopA, "Home") with { Location = new GeoPointDto(100, 0) }).IsValid);
    }

    [Fact]
    public void Validate_WhenLegIsValid_Passes()
    {
        Assert.True(LegValidator.Validate(ValidLeg()).IsValid);
    }

    [Fact]
    public void Validate_WhenLegFromAndToAreEqual_Fails()
    {
        var result = LegValidator.Validate(LegInput(null, StopA, StopA));

        Assert.Contains(result.Errors, item => item.ErrorCode == "TRAVEL_ITINERARY_LEG_SAME_STOP");
    }

    [Fact]
    public void Validate_WhenLegModeIsNotDefined_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { Mode = (TransportMode)99 }).IsValid);
    }

    [Fact]
    public void Validate_WhenLegRouteSourceIsNotDefined_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { RouteSource = (RouteSource)99 }).IsValid);
    }

    [Theory]
    [InlineData("ftp://example.com/x")]
    [InlineData("javascript:alert(1)")]
    [InlineData("not a url")]
    [InlineData("/relative")]
    public void Validate_WhenBookingUrlIsNotHttp_Fails(string url)
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { BookingUrl = url }).IsValid);
    }

    [Theory]
    [InlineData("http://example.com/x")]
    [InlineData("https://example.com/x")]
    [InlineData(null)]
    public void Validate_WhenBookingUrlIsHttpOrNull_Passes(string? url)
    {
        Assert.True(LegValidator.Validate(ValidLeg() with { BookingUrl = url }).IsValid);
    }

    [Fact]
    public void Validate_WhenBookingUrlIsTooLong_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { BookingUrl = "https://example.com/" + new string('a', 2000) }).IsValid);
    }

    [Fact]
    public void Validate_WhenCostHasValidCurrency_Passes()
    {
        Assert.True(LegValidator.Validate(ValidLeg() with { CostAmount = 10.5m, CurrencyCode = "PLN" }).IsValid);
    }

    [Fact]
    public void Validate_WhenCostHasNoCurrency_Fails()
    {
        var result = LegValidator.Validate(ValidLeg() with { CostAmount = 10m, CurrencyCode = null });

        Assert.Contains(result.Errors, item => item.ErrorCode == "TRAVEL_ITINERARY_CURRENCY_REQUIRED");
    }

    [Theory]
    [InlineData("pln")]
    [InlineData("PL")]
    [InlineData("PLNN")]
    [InlineData("P1N")]
    public void Validate_WhenCurrencyIsNotThreeUpperCaseLetters_Fails(string currency)
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { CostAmount = 1m, CurrencyCode = currency }).IsValid);
    }

    [Fact]
    public void Validate_WhenCostIsNegative_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { CostAmount = -1m, CurrencyCode = "PLN" }).IsValid);
    }

    [Fact]
    public void Validate_WhenDistanceOrDurationIsNegative_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { DistanceMeters = -1 }).IsValid);
        Assert.False(LegValidator.Validate(ValidLeg() with { DurationSeconds = -1 }).IsValid);
    }

    [Fact]
    public void Validate_WhenLegReferenceFieldsAreTooLong_Fails()
    {
        Assert.False(LegValidator.Validate(ValidLeg() with { Carrier = new string('c', 101) }).IsValid);
        Assert.False(LegValidator.Validate(ValidLeg() with { Number = new string('c', 101) }).IsValid);
        Assert.False(LegValidator.Validate(ValidLeg() with { BookingRef = new string('c', 101) }).IsValid);
        Assert.False(LegValidator.Validate(ValidLeg() with { Notes = new string('c', 4001) }).IsValid);
    }

    [Fact]
    public void Validate_WhenPlaceIsValid_Passes()
    {
        Assert.True(PlaceValidator.Validate(PlaceInput(PlaceId)).IsValid);
    }

    [Fact]
    public void Validate_WhenPlaceNameIsBlank_Fails()
    {
        Assert.False(PlaceValidator.Validate(PlaceInput(PlaceId) with { Name = " " }).IsValid);
    }

    [Fact]
    public void Validate_WhenPlaceUrlIsNotHttp_Fails()
    {
        Assert.False(PlaceValidator.Validate(PlaceInput(PlaceId) with { Url = "file:///etc/passwd" }).IsValid);
    }

    [Fact]
    public void Validate_WhenPlaceUrlIsHttps_Passes()
    {
        Assert.True(PlaceValidator.Validate(PlaceInput(PlaceId) with { Url = "https://example.com" }).IsValid);
    }

    [Fact]
    public void Validate_WhenPlaceLocationOrDurationIsInvalid_Fails()
    {
        Assert.False(PlaceValidator.Validate(PlaceInput(PlaceId) with { Location = new GeoPointDto(0, 181) }).IsValid);
        Assert.False(PlaceValidator.Validate(PlaceInput(PlaceId) with { PlannedDurationMinutes = -5 }).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceRequestIsValid_Passes()
    {
        Assert.True(new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(0)).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceExpectedVersionIsNegative_Fails()
    {
        Assert.False(new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(-1)).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceDefaultTimeZoneIsUnknown_Fails()
    {
        Assert.False(new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(0) with { DefaultTimeZoneId = "Nope/Zone" }).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceHasTooManyStops_Fails()
    {
        var stops = Enumerable.Range(0, 201).Select(index => StopInput(Guid.NewGuid(), $"S{index}")).ToArray();

        var result = new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(0) with { Stops = stops });

        Assert.Contains(result.Errors, item => item.ErrorCode == "TRAVEL_ITINERARY_STOP_LIMIT_EXCEEDED");
    }

    [Fact]
    public void Validate_WhenReplaceHasMaxStops_Passes()
    {
        var stops = Enumerable.Range(0, 200).Select(index => StopInput(Guid.NewGuid(), $"S{index}")).ToArray();

        Assert.True(new ReplaceItineraryRequestValidator().Validate(new ReplaceItineraryRequest(0, null, stops, [], [])).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceHasTooManyLegs_Fails()
    {
        var legs = Enumerable.Range(0, 201).Select(_ => LegInput(null, StopA, StopB)).ToArray();

        var result = new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(0) with { Legs = legs });

        Assert.Contains(result.Errors, item => item.ErrorCode == "TRAVEL_ITINERARY_LEG_LIMIT_EXCEEDED");
    }

    [Fact]
    public void Validate_WhenReplaceHasTooManyPlaces_Fails()
    {
        var places = Enumerable.Range(0, 501).Select(_ => PlaceInput(null)).ToArray();

        var result = new ReplaceItineraryRequestValidator().Validate(ReplaceRequest(0) with { Places = places });

        Assert.Contains(result.Errors, item => item.ErrorCode == "TRAVEL_ITINERARY_PLACE_LIMIT_EXCEEDED");
    }

    [Fact]
    public void Validate_WhenReplaceContainsInvalidLeg_ReportsNestedFailure()
    {
        var request = ReplaceRequest(0) with { Legs = [LegInput(null, StopA, StopA)] };

        Assert.False(new ReplaceItineraryRequestValidator().Validate(request).IsValid);
    }

    [Fact]
    public void Validate_WhenReplaceListsAreNull_Fails()
    {
        var request = new ReplaceItineraryRequest(0, null, null!, null!, null!);

        Assert.False(new ReplaceItineraryRequestValidator().Validate(request).IsValid);
    }

    [Fact]
    public void Validate_WhenValidateRequestIsValid_Passes()
    {
        Assert.True(new ValidateItineraryRequestValidator().Validate(new ValidateItineraryRequest([StopInput(StopA, "A")], [], [])).IsValid);
    }

    [Fact]
    public void Validate_WhenValidateRequestHasInvalidPlace_Fails()
    {
        var request = new ValidateItineraryRequest([], [], [PlaceInput(null) with { Name = "" }]);

        Assert.False(new ValidateItineraryRequestValidator().Validate(request).IsValid);
    }

    [Fact]
    public void Validate_WhenValidateRequestHasTooManyPlaces_Fails()
    {
        var places = Enumerable.Range(0, 501).Select(_ => PlaceInput(null)).ToArray();

        Assert.False(new ValidateItineraryRequestValidator().Validate(new ValidateItineraryRequest([], [], places)).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertStopRequestIsValid_Passes()
    {
        Assert.True(new UpsertStopRequestValidator().Validate(new UpsertStopRequest(0, StopInput(null, "A"))).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertStopRequestHasNegativeVersionOrBadStop_Fails()
    {
        Assert.False(new UpsertStopRequestValidator().Validate(new UpsertStopRequest(-1, StopInput(null, "A"))).IsValid);
        Assert.False(new UpsertStopRequestValidator().Validate(new UpsertStopRequest(0, StopInput(null, ""))).IsValid);
        Assert.False(new UpsertStopRequestValidator().Validate(new UpsertStopRequest(0, null!)).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertLegRequestIsValid_Passes()
    {
        Assert.True(new UpsertLegRequestValidator().Validate(new UpsertLegRequest(2, ValidLeg())).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertLegRequestHasNegativeVersionOrBadLeg_Fails()
    {
        Assert.False(new UpsertLegRequestValidator().Validate(new UpsertLegRequest(-1, ValidLeg())).IsValid);
        Assert.False(new UpsertLegRequestValidator().Validate(new UpsertLegRequest(0, LegInput(null, StopA, StopA))).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertPlaceRequestIsValid_Passes()
    {
        Assert.True(new UpsertPlaceRequestValidator().Validate(new UpsertPlaceRequest(0, PlaceInput(null))).IsValid);
    }

    [Fact]
    public void Validate_WhenUpsertPlaceRequestHasNegativeVersionOrBadPlace_Fails()
    {
        Assert.False(new UpsertPlaceRequestValidator().Validate(new UpsertPlaceRequest(-1, PlaceInput(null))).IsValid);
        Assert.False(new UpsertPlaceRequestValidator().Validate(new UpsertPlaceRequest(0, PlaceInput(null) with { Name = "" })).IsValid);
    }

    [Fact]
    public void Validate_WhenReorderListIsNonEmpty_Passes()
    {
        Assert.True(new ReorderStopsRequestValidator().Validate(new ReorderStopsRequest(1, [StopA, StopB])).IsValid);
    }

    [Fact]
    public void Validate_WhenReorderListIsEmptyNullOrVersionNegative_Fails()
    {
        var validator = new ReorderStopsRequestValidator();

        Assert.False(validator.Validate(new ReorderStopsRequest(1, [])).IsValid);
        Assert.False(validator.Validate(new ReorderStopsRequest(1, null!)).IsValid);
        Assert.False(validator.Validate(new ReorderStopsRequest(-1, [StopA])).IsValid);
    }

    [Fact]
    public void Validate_WhenReorderListExceedsStopLimit_Fails()
    {
        var ids = Enumerable.Range(0, 201).Select(_ => Guid.NewGuid()).ToArray();

        Assert.False(new ReorderStopsRequestValidator().Validate(new ReorderStopsRequest(1, ids)).IsValid);
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(7, true)]
    [InlineData(-1, false)]
    public void Validate_WhenComputeRouteVersionVaries_MatchesNonNegativeRule(long version, bool expected)
    {
        Assert.Equal(expected, new ComputeLegRouteRequestValidator().Validate(new ComputeLegRouteRequest(version)).IsValid);
    }

    [Theory]
    [InlineData(0, true)]
    [InlineData(3, true)]
    [InlineData(-1, false)]
    public void Validate_WhenDeleteVersionVaries_MatchesNonNegativeRule(long version, bool expected)
    {
        Assert.Equal(expected, new DeleteItineraryItemRequestValidator().Validate(new DeleteItineraryItemRequest(version)).IsValid);
    }
}
