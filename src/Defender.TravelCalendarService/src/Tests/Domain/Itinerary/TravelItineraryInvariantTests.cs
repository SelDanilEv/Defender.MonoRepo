using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Exceptions;
using Defender.TravelCalendarService.Domain.ValueObjects;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ItineraryTestData;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class TravelItineraryInvariantTests
{
    private static readonly Guid A = Id(1);
    private static readonly Guid B = Id(2);

    private static TravelItinerary TwoStops() => With([Stop(A, "A"), Stop(B, "B")]);

    private static void AssertCode(string code, Action action)
    {
        var exception = Assert.IsAssignableFrom<TravelCalendarDomainException>(Record.Exception(action));
        Assert.Equal(code, exception.Code);
    }

    [Fact]
    public void Create_WhenCalled_StartsAtVersionZeroWithOwnerAndEventIds()
    {
        var itinerary = Empty();

        Assert.Equal(0, itinerary.Version);
        Assert.Equal(EventId, itinerary.EventId);
        Assert.Equal(OwnerId, itinerary.OwnerUserId);
        Assert.Equal(Now, itinerary.CreatedAtUtc);
        Assert.Equal(Now, itinerary.UpdatedAtUtc);
        Assert.Empty(itinerary.Stops);
    }

    [Fact]
    public void UpsertStop_WhenNameIsBlank_ThrowsNameInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.NameInvalid, () => Empty().UpsertStop(Stop(name: "   "), Now));
    }

    [Fact]
    public void UpsertStop_WhenNameIsTooLong_ThrowsNameInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.NameInvalid, () => Empty().UpsertStop(Stop(name: new string('n', 201)), Now));
    }

    [Fact]
    public void UpsertStop_WhenNameIsAtLimit_Succeeds()
    {
        var stop = Empty().UpsertStop(Stop(name: new string('n', 200)), Now);

        Assert.Equal(200, stop.Name.Length);
    }

    [Theory]
    [InlineData(4001, 0, 0)]
    [InlineData(0, 301, 0)]
    [InlineData(0, 0, 101)]
    public void UpsertStop_WhenTextExceedsLimit_ThrowsTextTooLong(int notesLength, int addressLength, int hotelRefLength)
    {
        var draft = Stop() with
        {
            Notes = new string('x', notesLength),
            Address = new string('x', addressLength),
            HotelRef = new string('x', hotelRefLength),
        };

        AssertCode(TravelItineraryErrorCodes.TextTooLong, () => Empty().UpsertStop(draft, Now));
    }

    [Fact]
    public void UpsertStop_WhenTextIsAtLimit_Succeeds()
    {
        var draft = Stop() with { Notes = new string('x', 4000), Address = new string('x', 300), HotelRef = new string('x', 100) };

        var stop = Empty().UpsertStop(draft, Now);

        Assert.Equal(4000, stop.Notes!.Length);
    }

    [Fact]
    public void UpsertStop_WhenTimeZoneDoesNotExist_ThrowsTimeZoneInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.TimeZoneInvalid, () => Empty().UpsertStop(Stop(timeZoneId: "Mars/Olympus_Mons"), Now));
    }

    [Theory]
    [InlineData(ItineraryTestData.Warsaw)]
    [InlineData(ItineraryTestData.Tbilisi)]
    [InlineData("UTC")]
    public void UpsertStop_WhenTimeZoneIsKnown_Succeeds(string timeZoneId)
    {
        var stop = Empty().UpsertStop(Stop(timeZoneId: timeZoneId), Now);

        Assert.Equal(timeZoneId, stop.TimeZoneId);
    }

    [Fact]
    public void Replace_WhenDefaultTimeZoneDoesNotExist_ThrowsTimeZoneInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.TimeZoneInvalid, () => Empty().Replace("Nowhere/Land", [], [], [], Now));
    }

    [Theory]
    [InlineData(-90.1, 0)]
    [InlineData(90.1, 0)]
    [InlineData(0, -180.1)]
    [InlineData(0, 180.1)]
    [InlineData(double.NaN, 0)]
    public void GeoPoint_WhenCoordinatesAreOutOfRange_ThrowsCoordinatesInvalid(double lat, double lng)
    {
        AssertCode(TravelItineraryErrorCodes.CoordinatesInvalid, () => new GeoPoint(lat, lng));
    }

    [Theory]
    [InlineData(-90, -180)]
    [InlineData(90, 180)]
    public void GeoPoint_WhenCoordinatesAreOnTheBoundary_IsAccepted(double lat, double lng)
    {
        var point = new GeoPoint(lat, lng);

        Assert.Equal((lat, lng), (point.Lat, point.Lng));
    }

    [Fact]
    public void UpsertLeg_WhenFromAndToAreTheSame_ThrowsLegSameStop()
    {
        AssertCode(TravelItineraryErrorCodes.LegSameStop, () => TwoStops().UpsertLeg(Leg(A, A), Now));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void UpsertLeg_WhenAStopDoesNotExist_ThrowsStopNotFound(bool unknownFrom)
    {
        var draft = unknownFrom ? Leg(Id(99), B) : Leg(A, Id(99));

        AssertCode(TravelItineraryErrorCodes.StopNotFound, () => TwoStops().UpsertLeg(draft, Now));
    }

    [Fact]
    public void UpsertLeg_WhenCostHasNoCurrency_ThrowsCurrencyRequired()
    {
        AssertCode(TravelItineraryErrorCodes.CurrencyRequired, () => TwoStops().UpsertLeg(Leg(A, B, costAmount: 10m), Now));
    }

    [Theory]
    [InlineData("pln")]
    [InlineData("PL")]
    [InlineData("PLNN")]
    [InlineData("P1N")]
    public void UpsertLeg_WhenCurrencyIsNotThreeUpperCaseLetters_ThrowsCurrencyInvalid(string currency)
    {
        AssertCode(TravelItineraryErrorCodes.CurrencyInvalid, () => TwoStops().UpsertLeg(Leg(A, B, costAmount: 10m, currencyCode: currency), Now));
    }

    [Fact]
    public void UpsertLeg_WhenCostIsNegative_ThrowsCostNegative()
    {
        AssertCode(TravelItineraryErrorCodes.CostNegative, () => TwoStops().UpsertLeg(Leg(A, B, costAmount: -0.01m, currencyCode: "PLN"), Now));
    }

    [Fact]
    public void UpsertLeg_WhenCostIsZeroWithCurrency_Succeeds()
    {
        var leg = TwoStops().UpsertLeg(Leg(A, B, costAmount: 0m, currencyCode: "PLN"), Now);

        Assert.Equal(0m, leg.CostAmount);
    }

    [Theory]
    [InlineData("ftp://example.com/file")]
    [InlineData("javascript:alert(1)")]
    [InlineData("example.com/booking")]
    [InlineData("file:///etc/passwd")]
    public void UpsertLeg_WhenBookingUrlIsNotHttpOrHttps_ThrowsUrlInvalid(string url)
    {
        AssertCode(TravelItineraryErrorCodes.UrlInvalid, () => TwoStops().UpsertLeg(Leg(A, B, bookingUrl: url), Now));
    }

    [Theory]
    [InlineData("http://example.com/a")]
    [InlineData("https://example.com/a")]
    public void UpsertLeg_WhenBookingUrlIsHttpOrHttps_Succeeds(string url)
    {
        var leg = TwoStops().UpsertLeg(Leg(A, B, bookingUrl: url), Now);

        Assert.Equal(url, leg.BookingUrl);
    }

    [Fact]
    public void UpsertLeg_WhenBookingUrlExceedsLimit_ThrowsTextTooLong()
    {
        var url = "https://example.com/" + new string('a', 2000);

        AssertCode(TravelItineraryErrorCodes.TextTooLong, () => TwoStops().UpsertLeg(Leg(A, B, bookingUrl: url), Now));
    }

    [Theory]
    [InlineData(101, 0, 0)]
    [InlineData(0, 101, 0)]
    [InlineData(0, 0, 101)]
    public void UpsertLeg_WhenCarrierNumberOrBookingRefExceedsLimit_ThrowsTextTooLong(int carrier, int number, int bookingRef)
    {
        var draft = Leg(A, B) with { Carrier = new string('x', carrier), Number = new string('x', number), BookingRef = new string('x', bookingRef) };

        AssertCode(TravelItineraryErrorCodes.TextTooLong, () => TwoStops().UpsertLeg(draft, Now));
    }

    [Fact]
    public void UpsertLeg_WhenDistanceIsNegative_ThrowsNumberNegative()
    {
        AssertCode(TravelItineraryErrorCodes.NumberNegative, () => TwoStops().UpsertLeg(Leg(A, B, distanceMeters: -1), Now));
    }

    [Fact]
    public void UpsertLeg_WhenArriveIsBeforeDepart_IsAcceptedAsDraft()
    {
        var leg = TwoStops().UpsertLeg(Leg(A, B, departAt: "2026-12-10T10:00:00+01:00", arriveAt: "2026-12-10T09:00:00+01:00"), Now);

        Assert.True(leg.ArriveAt < leg.DepartAt);
    }

    [Fact]
    public void UpsertPlace_WhenNearStopDoesNotExist_ThrowsStopNotFound()
    {
        AssertCode(TravelItineraryErrorCodes.StopNotFound, () => TwoStops().UpsertPlace(Place(nearStopId: Id(99)), Now));
    }

    [Fact]
    public void UpsertPlace_WhenNearStopIsNull_Succeeds()
    {
        var place = TwoStops().UpsertPlace(Place(), Now);

        Assert.Null(place.NearStopId);
    }

    [Fact]
    public void UpsertPlace_WhenUrlIsNotHttp_ThrowsUrlInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.UrlInvalid, () => TwoStops().UpsertPlace(Place(url: "ftp://example.com"), Now));
    }

    [Fact]
    public void UpsertPlace_WhenNameIsBlank_ThrowsNameInvalid()
    {
        AssertCode(TravelItineraryErrorCodes.NameInvalid, () => TwoStops().UpsertPlace(Place(name: ""), Now));
    }

    [Fact]
    public void Replace_WhenMoreThanTwoHundredStops_ThrowsStopLimitExceeded()
    {
        var stops = Enumerable.Range(0, 201).Select(_ => Stop()).ToList();

        AssertCode(TravelItineraryErrorCodes.StopLimitExceeded, () => Empty().Replace(null, stops, [], [], Now));
    }

    [Fact]
    public void Replace_WhenExactlyTwoHundredStops_Succeeds()
    {
        var itinerary = With(Enumerable.Range(0, 200).Select(_ => Stop()).ToList());

        Assert.Equal(200, itinerary.Stops.Count);
    }

    [Fact]
    public void Replace_WhenMoreThanTwoHundredLegs_ThrowsLegLimitExceeded()
    {
        var legs = Enumerable.Range(0, 201).Select(_ => Leg(A, B)).ToList();

        AssertCode(TravelItineraryErrorCodes.LegLimitExceeded, () => Empty().Replace(null, [Stop(A), Stop(B)], legs, [], Now));
    }

    [Fact]
    public void Replace_WhenMoreThanFiveHundredPlaces_ThrowsPlaceLimitExceeded()
    {
        var places = Enumerable.Range(0, 501).Select(_ => Place()).ToList();

        AssertCode(TravelItineraryErrorCodes.PlaceLimitExceeded, () => Empty().Replace(null, [], [], places, Now));
    }

    [Fact]
    public void Replace_WhenExactlyFiveHundredPlaces_Succeeds()
    {
        var itinerary = With([], [], Enumerable.Range(0, 500).Select(_ => Place()).ToList());

        Assert.Equal(500, itinerary.Places.Count);
    }

    [Fact]
    public void UpsertStop_WhenItineraryIsFull_ThrowsStopLimitExceededAndKeepsState()
    {
        var itinerary = With(Enumerable.Range(0, 200).Select(_ => Stop()).ToList());

        AssertCode(TravelItineraryErrorCodes.StopLimitExceeded, () => itinerary.UpsertStop(Stop(), Now));

        Assert.Equal(200, itinerary.Stops.Count);
        Assert.Equal(1, itinerary.Version);
    }

    [Fact]
    public void UpsertStop_WhenUpdatingExistingStopInFullItinerary_Succeeds()
    {
        var stops = Enumerable.Range(1, 200).Select(index => Stop(Id(index))).ToList();
        var itinerary = With(stops);

        itinerary.UpsertStop(Stop(Id(5), "Renamed"), Now);

        Assert.Equal("Renamed", itinerary.Stops.Single(item => item.Id == Id(5)).Name);
    }

    [Fact]
    public void UpsertLeg_WhenItineraryIsFull_ThrowsLegLimitExceeded()
    {
        var itinerary = With([Stop(A), Stop(B)], Enumerable.Range(0, 200).Select(_ => Leg(A, B)).ToList());

        AssertCode(TravelItineraryErrorCodes.LegLimitExceeded, () => itinerary.UpsertLeg(Leg(A, B), Now));
    }

    [Fact]
    public void UpsertPlace_WhenItineraryIsFull_ThrowsPlaceLimitExceeded()
    {
        var itinerary = With([], [], Enumerable.Range(0, 500).Select(_ => Place()).ToList());

        AssertCode(TravelItineraryErrorCodes.PlaceLimitExceeded, () => itinerary.UpsertPlace(Place(), Now));
    }

    [Fact]
    public void Replace_WhenStopIdsRepeat_ThrowsDuplicateId()
    {
        AssertCode(TravelItineraryErrorCodes.DuplicateId, () => Empty().Replace(null, [Stop(A), Stop(A)], [], [], Now));
    }

    [Fact]
    public void Replace_WhenAnyItemIsInvalid_KeepsPreviousStateAndVersion()
    {
        var itinerary = TwoStops();

        AssertCode(TravelItineraryErrorCodes.LegSameStop, () => itinerary.Replace(null, [Stop(Id(7))], [Leg(Id(7), Id(7))], [], Now));

        Assert.Equal([A, B], itinerary.Stops.Select(item => item.Id));
        Assert.Equal(1, itinerary.Version);
    }
}
