using Defender.TravelCalendarService.Domain.Entities;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ContractWorkedExample;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class TravelItineraryMongoCompatibilityTests
{
    private static BsonDocument Serialize(TravelItinerary itinerary) => itinerary.ToBsonDocument();

    [Fact]
    public void ToBsonDocument_WhenItineraryIsPopulated_StoresGuidsAsStringsAndTimesAsInstantWithOffset()
    {
        var itinerary = Build();

        var document = Serialize(itinerary);

        Assert.Equal(BsonType.String, document["_id"].BsonType);
        Assert.Equal(itinerary.Id.ToString(), document["_id"].AsString);
        Assert.Equal(BsonType.String, document["EventId"].BsonType);
        Assert.Equal(BsonType.String, document["OwnerUserId"].BsonType);
        Assert.Equal(BsonType.DateTime, document["CreatedAtUtc"].BsonType);
        var stop = document["Stops"].AsBsonArray[1].AsBsonDocument;
        Assert.Equal(BsonType.String, stop["_id"].BsonType);
        Assert.Equal(Waw.ToString(), stop["_id"].AsString);
        var arriveAt = stop["ArriveAt"].AsBsonDocument;
        Assert.Equal(BsonType.DateTime, arriveAt["utc"].BsonType);
        Assert.Equal(At("2026-12-10T05:35:00+01:00").UtcDateTime, arriveAt["utc"].ToUniversalTime());
        Assert.Equal(60, arriveAt["offsetMinutes"].AsInt32);
        var leg = document["Legs"].AsBsonArray[1].AsBsonDocument;
        Assert.Equal(Kut.ToString(), leg["ToStopId"].AsString);
        Assert.Equal("Flight", leg["Mode"].AsString);
        Assert.Equal("GreatCircle", leg["RouteSource"].AsString);
        Assert.Equal(Hotel.ToString(), document["Places"].AsBsonArray[0].AsBsonDocument["NearStopId"].AsString);
        Assert.Equal(BsonType.Null, document["Places"].AsBsonArray[1].AsBsonDocument["PlannedStart"].BsonType);
    }

    [Fact]
    public void Deserialize_WhenItineraryWasSerialized_RoundTripsEveryField()
    {
        var original = Build();

        var restored = BsonSerializer.Deserialize<TravelItinerary>(Serialize(original));

        Assert.Equal((original.Id, original.EventId, original.OwnerUserId), (restored.Id, restored.EventId, restored.OwnerUserId));
        Assert.Equal((original.Version, original.DefaultTimeZoneId), (restored.Version, restored.DefaultTimeZoneId));
        Assert.Equal((original.CreatedAtUtc, original.UpdatedAtUtc), (restored.CreatedAtUtc, restored.UpdatedAtUtc));
        Assert.Equal(original.Stops.Count, restored.Stops.Count);
        foreach (var (before, after) in original.Stops.Zip(restored.Stops))
        {
            Assert.Equal((before.Id, before.Order, before.Name, before.Kind), (after.Id, after.Order, after.Name, after.Kind));
            Assert.Equal(before.Location, after.Location);
            Assert.Equal((before.Address, before.TimeZoneId, before.Notes, before.HotelRef), (after.Address, after.TimeZoneId, after.Notes, after.HotelRef));
            Assert.Equal(before.ArriveAt, after.ArriveAt);
            Assert.Equal(before.DepartAt, after.DepartAt);
        }

        foreach (var (before, after) in original.Legs.Zip(restored.Legs))
        {
            Assert.Equal((before.Id, before.FromStopId, before.ToStopId, before.Mode), (after.Id, after.FromStopId, after.ToStopId, after.Mode));
            Assert.Equal((before.DepartAt, before.ArriveAt), (after.DepartAt, after.ArriveAt));
            Assert.Equal((before.Carrier, before.Number, before.BookingRef, before.BookingUrl), (after.Carrier, after.Number, after.BookingRef, after.BookingUrl));
            Assert.Equal((before.CostAmount, before.CurrencyCode, before.RouteSource, before.Status), (after.CostAmount, after.CurrencyCode, after.RouteSource, after.Status));
        }

        foreach (var (before, after) in original.Places.Zip(restored.Places))
        {
            Assert.Equal((before.Id, before.Name, before.Location, before.NearStopId), (after.Id, after.Name, after.Location, after.NearStopId));
            Assert.Equal((before.PlannedStart, before.PlannedDurationMinutes, before.IsMustVisit, before.Url), (after.PlannedStart, after.PlannedDurationMinutes, after.IsMustVisit, after.Url));
        }
    }

    [Fact]
    public void Deserialize_WhenItineraryWasSerialized_KeepsOriginalOffsetAndInstant()
    {
        var restored = BsonSerializer.Deserialize<TravelItinerary>(Serialize(Build()));

        var warsawTime = restored.Stops[1].ArriveAt!.Value;
        var tbilisiTime = restored.Stops[2].ArriveAt!.Value;
        Assert.Equal(TimeSpan.FromHours(1), warsawTime.Offset);
        Assert.Equal(At("2026-12-10T05:35:00+01:00").UtcDateTime, warsawTime.UtcDateTime);
        Assert.Equal(TimeSpan.FromHours(4), tbilisiTime.Offset);
        Assert.Equal(At("2026-12-10T14:40:00+04:00").UtcDateTime, tbilisiTime.UtcDateTime);
        Assert.Equal(TimeSpan.FromHours(4), restored.Legs[1].ArriveAt!.Value.Offset);
    }

    [Fact]
    public void Analyze_WhenWorkedExampleWasRoundTrippedThroughBson_ReturnsNoWarnings()
    {
        var restored = BsonSerializer.Deserialize<TravelItinerary>(Serialize(Build()));

        var analysis = restored.Analyze(EventStart, EventEnd);

        Assert.Empty(analysis.Warnings);
    }

    [Fact]
    public void Deserialize_WhenItineraryWasRestored_StillAcceptsMutationsAndKeepsVersion()
    {
        var restored = BsonSerializer.Deserialize<TravelItinerary>(Serialize(Build()));

        restored.RemoveLeg(TaxiLeg, Now.AddMinutes(1));

        Assert.Equal(2, restored.Version);
        Assert.Equal(2, restored.Legs.Count);
    }

    [Fact]
    public void Deserialize_WhenDocumentHasUnknownField_IgnoresIt()
    {
        var document = Serialize(Empty());
        document["FutureField"] = 1;

        var restored = BsonSerializer.Deserialize<TravelItinerary>(document);

        Assert.Equal(0, restored.Version);
    }

    [Fact]
    public void Deserialize_WhenEmptyItineraryWasSerialized_RestoresEmptyLists()
    {
        var restored = BsonSerializer.Deserialize<TravelItinerary>(Serialize(Empty()));

        Assert.Empty(restored.Stops);
        Assert.Empty(restored.Legs);
        Assert.Empty(restored.Places);
    }

    private static DateTimeOffset At(string iso) => ItineraryTestData.At(iso);

    private static DateTimeOffset Now => ItineraryTestData.Now;

    private static TravelItinerary Empty() => ItineraryTestData.Empty();
}
