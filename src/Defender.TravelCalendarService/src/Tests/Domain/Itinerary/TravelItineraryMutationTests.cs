using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Exceptions;
using static Defender.TravelCalendarService.Tests.Domain.Itinerary.ItineraryTestData;

namespace Defender.TravelCalendarService.Tests.Domain.Itinerary;

public class TravelItineraryMutationTests
{
    private static readonly Guid A = Id(1);
    private static readonly Guid B = Id(2);
    private static readonly Guid C = Id(3);
    private static readonly DateTimeOffset Later = Now.AddMinutes(5);

    private static TravelItinerary Full() => With(
        [Stop(A, "A"), Stop(B, "B"), Stop(C, "C")],
        [Leg(A, B, id: Id(11)), Leg(B, C, id: Id(12))],
        [Place(Id(21), nearStopId: B), Place(Id(22), nearStopId: A)]);

    [Fact]
    public void RemoveStop_WhenStopHasLegsAndNoCascade_ThrowsStopHasLegsConflictAndChangesNothing()
    {
        var itinerary = Full();
        var version = itinerary.Version;

        var exception = Assert.Throws<TravelCalendarConflictException>(() => itinerary.RemoveStop(B, false, Later));

        Assert.Equal("TRAVEL_ITINERARY_STOP_HAS_LEGS", exception.Code);
        Assert.Equal(3, itinerary.Stops.Count);
        Assert.Equal(2, itinerary.Legs.Count);
        Assert.Equal(version, itinerary.Version);
    }

    [Fact]
    public void RemoveStop_WhenCascade_RemovesConnectedLegsAndClearsPlaceReferences()
    {
        var itinerary = Full();

        itinerary.RemoveStop(B, true, Later);

        Assert.Equal([A, C], itinerary.Stops.Select(item => item.Id));
        Assert.Empty(itinerary.Legs);
        Assert.Null(itinerary.Places.Single(item => item.Id == Id(21)).NearStopId);
        Assert.Equal(A, itinerary.Places.Single(item => item.Id == Id(22)).NearStopId);
    }

    [Fact]
    public void RemoveStop_WhenCascadeKeepsUnrelatedLegs_RemovesOnlyConnectedLegs()
    {
        var itinerary = With([Stop(A), Stop(B), Stop(C)], [Leg(A, B, id: Id(11)), Leg(B, C, id: Id(12)), Leg(A, C, id: Id(13))]);

        itinerary.RemoveStop(A, true, Later);

        Assert.Equal([Id(12)], itinerary.Legs.Select(item => item.Id));
    }

    [Fact]
    public void RemoveStop_WhenStopHasNoLegs_RemovesWithoutCascadeAndRenumbersOrder()
    {
        var itinerary = With([Stop(A), Stop(B), Stop(C)]);

        itinerary.RemoveStop(A, false, Later);

        Assert.Equal([(B, 0), (C, 1)], itinerary.OrderedStops().Select(item => (item.Id, item.Order)));
    }

    [Fact]
    public void RemoveStop_WhenStopDoesNotExist_ThrowsNotFound()
    {
        Assert.Throws<TravelCalendarNotFoundException>(() => Full().RemoveStop(Id(99), true, Later));
    }

    [Fact]
    public void RemoveLegAndRemovePlace_WhenItemsExist_RemoveThem()
    {
        var itinerary = Full();

        itinerary.RemoveLeg(Id(11), Later);
        itinerary.RemovePlace(Id(21), Later);

        Assert.Equal([Id(12)], itinerary.Legs.Select(item => item.Id));
        Assert.Equal([Id(22)], itinerary.Places.Select(item => item.Id));
        Assert.Equal(3, itinerary.Version);
    }

    [Fact]
    public void RemoveLegAndRemovePlace_WhenItemsDoNotExist_ThrowNotFound()
    {
        var itinerary = Full();

        Assert.Throws<TravelCalendarNotFoundException>(() => itinerary.RemoveLeg(Id(99), Later));
        Assert.Throws<TravelCalendarNotFoundException>(() => itinerary.RemovePlace(Id(99), Later));
    }

    [Fact]
    public void ReorderStops_WhenFullOrderedListIsGiven_RewritesOrder()
    {
        var itinerary = Full();

        itinerary.ReorderStops([C, A, B], Later);

        Assert.Equal([(C, 0), (A, 1), (B, 2)], itinerary.Stops.Select(item => (item.Id, item.Order)));
    }

    [Fact]
    public void ReorderStops_WhenListIsIncompleteOrUnknownOrDuplicated_ThrowsReorderMismatch()
    {
        var itinerary = Full();

        foreach (var ids in new[] { new[] { A, B }, [A, B, Id(99)], [A, A, B] })
        {
            var exception = Assert.Throws<TravelCalendarValidationException>(() => itinerary.ReorderStops(ids, Later));
            Assert.Equal(TravelItineraryErrorCodes.ReorderMismatch, exception.Code);
        }

        Assert.Equal(1, itinerary.Version);
    }

    [Fact]
    public void Replace_WhenIdsAreAbsent_GeneratesIdsAndDefaultsOrderToListIndex()
    {
        var stopA = Stop(name: "A");
        var stopB = Stop(name: "B");

        var itinerary = With([stopA, stopB]);

        Assert.All(itinerary.Stops, stop => Assert.NotEqual(Guid.Empty, stop.Id));
        Assert.Equal([0, 1], itinerary.Stops.Select(item => item.Order));
        Assert.NotEqual(itinerary.Stops[0].Id, itinerary.Stops[1].Id);
    }

    [Fact]
    public void Replace_WhenExplicitOrderIsGiven_KeepsItAndOrdersStopsByIt()
    {
        var itinerary = With([Stop(A, "A", order: 5), Stop(B, "B", order: 1)]);

        Assert.Equal([B, A], itinerary.OrderedStops().Select(item => item.Id));
    }

    [Fact]
    public void Replace_WhenCalledOnPopulatedItinerary_ReplacesEveryList()
    {
        var itinerary = Full();

        itinerary.Replace(Warsaw, [Stop(Id(7), "Only")], [], [], Later);

        Assert.Equal([Id(7)], itinerary.Stops.Select(item => item.Id));
        Assert.Empty(itinerary.Legs);
        Assert.Empty(itinerary.Places);
        Assert.Equal(Warsaw, itinerary.DefaultTimeZoneId);
    }

    [Fact]
    public void Mutations_WhenSuccessful_IncrementVersionByOneEachAndUpdateTimestamp()
    {
        var itinerary = Empty();

        itinerary.Replace(null, [Stop(A), Stop(B)], [], [], Later);
        Assert.Equal(1, itinerary.Version);
        itinerary.UpsertStop(Stop(C), Later);
        itinerary.UpsertLeg(Leg(A, B, id: Id(11)), Later);
        itinerary.UpsertPlace(Place(), Later);
        itinerary.SetLegRoute(Id(11), "abc", 10, 20, RouteSource.Straight, Later);
        itinerary.ReorderStops([C, B, A], Later);
        itinerary.RemovePlace(itinerary.Places[0].Id, Later);
        itinerary.RemoveLeg(Id(11), Later);
        itinerary.RemoveStop(C, false, Later);

        Assert.Equal(9, itinerary.Version);
        Assert.Equal(Later, itinerary.UpdatedAtUtc);
        Assert.Equal(Now, itinerary.CreatedAtUtc);
    }

    [Fact]
    public void Mutations_WhenRejected_DoNotIncrementVersion()
    {
        var itinerary = Full();

        Assert.ThrowsAny<TravelCalendarDomainException>(() => itinerary.UpsertLeg(Leg(A, A), Later));
        Assert.ThrowsAny<TravelCalendarDomainException>(() => itinerary.RemoveStop(A, false, Later));

        Assert.Equal(1, itinerary.Version);
        Assert.Equal(Now, itinerary.UpdatedAtUtc);
    }

    [Fact]
    public void UpsertStop_WhenIdIsAbsent_AppendsWithNextOrderAndGeneratesId()
    {
        var itinerary = With([Stop(A), Stop(B)]);

        var stop = itinerary.UpsertStop(Stop(name: "New"), Later);

        Assert.NotEqual(Guid.Empty, stop.Id);
        Assert.Equal(2, stop.Order);
        Assert.Equal(3, itinerary.Stops.Count);
    }

    [Fact]
    public void UpsertStop_WhenIdExists_UpdatesInPlaceAndKeepsOrderWhenNotGiven()
    {
        var itinerary = With([Stop(A, "A"), Stop(B, "B")]);

        itinerary.UpsertStop(Stop(B, "B renamed"), Later);

        var stop = itinerary.Stops.Single(item => item.Id == B);
        Assert.Equal("B renamed", stop.Name);
        Assert.Equal(1, stop.Order);
        Assert.Equal(2, itinerary.Stops.Count);
    }

    [Fact]
    public void UpsertLegAndPlace_WhenIdExists_ReplaceTheItem()
    {
        var itinerary = Full();

        itinerary.UpsertLeg(Leg(A, C, TransportMode.Train, id: Id(11)), Later);
        itinerary.UpsertPlace(Place(Id(21), "Renamed", C), Later);

        Assert.Equal(2, itinerary.Legs.Count);
        Assert.Equal(TransportMode.Train, itinerary.Legs.Single(item => item.Id == Id(11)).Mode);
        Assert.Equal(("Renamed", C), (itinerary.Places.Single(item => item.Id == Id(21)).Name, itinerary.Places.Single(item => item.Id == Id(21)).NearStopId));
    }

    [Fact]
    public void SetLegRoute_WhenLegExists_StoresGeometryDistanceDurationAndSource()
    {
        var itinerary = Full();

        itinerary.SetLegRoute(Id(11), "_p~iF~ps|U", 1234, 567, RouteSource.FossgisOsrm, Later);

        var leg = itinerary.Legs.Single(item => item.Id == Id(11));
        Assert.Equal(("_p~iF~ps|U", 1234, 567, RouteSource.FossgisOsrm), (leg.Geometry, leg.DistanceMeters, leg.DurationSeconds, leg.RouteSource));
    }

    [Fact]
    public void SetLegRoute_WhenLegIsUnknown_ThrowsNotFound()
    {
        Assert.Throws<TravelCalendarNotFoundException>(() => Full().SetLegRoute(Id(99), "g", 1, 1, RouteSource.Manual, Later));
    }

    [Fact]
    public void UpsertLeg_WhenRouteSourceIsAbsent_DefaultsToManual()
    {
        var leg = Full().UpsertLeg(Leg(A, B), Later);

        Assert.Equal(RouteSource.Manual, leg.RouteSource);
    }
}
