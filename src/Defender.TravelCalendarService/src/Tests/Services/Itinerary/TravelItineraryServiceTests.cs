using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Entities;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Exceptions;
using Defender.TravelCalendarService.Domain.ValueObjects;
using Moq;
using static Defender.TravelCalendarService.Tests.Services.Itinerary.ItineraryServiceFixture;

namespace Defender.TravelCalendarService.Tests.Services.Itinerary;

public class TravelItineraryServiceTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;

    [Fact]
    public async Task GetAsync_WhenNoItineraryExists_ReturnsEmptyVersionZeroWithoutWriting()
    {
        var fixture = new ItineraryServiceFixture();

        var result = await fixture.CreateService().GetAsync(fixture.OwnerId, fixture.Event.Id, Ct);

        Assert.Equal(0, result.Version);
        Assert.Empty(result.Stops);
        Assert.Empty(result.Legs);
        Assert.Empty(result.Places);
        Assert.Equal(fixture.Event.Id, result.EventId);
        fixture.ItineraryRepository.Verify(item => item.AddAsync(It.IsAny<TravelItinerary>(), It.IsAny<CancellationToken>()), Times.Never);
        fixture.ItineraryRepository.Verify(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), It.IsAny<long>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task GetAsync_WhenUserIsAcceptedParticipant_ReturnsItinerary()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();
        var guest = fixture.AddParticipant(TravelParticipantStatus.Accepted);

        var result = await fixture.CreateService().GetAsync(guest, fixture.Event.Id, Ct);

        Assert.Equal(1, result.Version);
        Assert.Equal(2, result.Stops.Count);
    }

    [Theory]
    [InlineData(TravelParticipantStatus.Pending)]
    [InlineData(TravelParticipantStatus.Declined)]
    public async Task GetAsync_WhenParticipantHasNotAccepted_ThrowsNotFound(TravelParticipantStatus status)
    {
        var fixture = new ItineraryServiceFixture();
        var guest = fixture.AddParticipant(status);

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().GetAsync(guest, fixture.Event.Id, Ct));
    }

    [Fact]
    public async Task GetAsync_WhenUserIsNotParticipant_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().GetAsync(Guid.NewGuid(), fixture.Event.Id, Ct));
    }

    [Fact]
    public async Task GetAsync_WhenEventIsMissing_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().GetAsync(fixture.OwnerId, Guid.NewGuid(), Ct));
    }

    [Theory]
    [InlineData(TravelParticipantStatus.Accepted)]
    [InlineData(TravelParticipantStatus.Pending)]
    [InlineData(TravelParticipantStatus.Declined)]
    public async Task ReplaceAsync_WhenCallerIsNotOwner_ThrowsNotFoundAndWritesNothing(TravelParticipantStatus status)
    {
        var fixture = new ItineraryServiceFixture();
        var guest = fixture.AddParticipant(status);

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().ReplaceAsync(guest, fixture.Event.Id, ReplaceRequest(0), Ct));

        fixture.ItineraryRepository.Verify(item => item.AddAsync(It.IsAny<TravelItinerary>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ReplaceAsync_WhenCallerIsStranger_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().ReplaceAsync(Guid.NewGuid(), fixture.Event.Id, ReplaceRequest(0), Ct));
    }

    [Fact]
    public async Task ReplaceAsync_WhenFirstWrite_CreatesVersionOneWithAnalysis()
    {
        var fixture = new ItineraryServiceFixture();

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct);

        Assert.Equal(1, result.Version);
        Assert.Equal(fixture.OwnerId, result.OwnerUserId);
        Assert.Equal(2, result.Stops.Count);
        Assert.Single(result.Legs);
        Assert.NotEmpty(result.Timeline);
        Assert.NotNull(result.Totals);
        fixture.ItineraryRepository.Verify(item => item.AddAsync(It.Is<TravelItinerary>(itinerary => itinerary.Version == 1), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ReplaceAsync_WhenExistingAndVersionMatches_ReplacesWithOldVersionFilter()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(1), Ct);

        Assert.Equal(2, result.Version);
        fixture.ItineraryRepository.Verify(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), 1, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ReplaceAsync_WhenExpectedVersionIsStale_ThrowsConflictWithCurrentVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var exception = await Assert.ThrowsAsync<TravelItineraryVersionConflictException>(() => fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct));

        Assert.Equal("TRAVEL_ITINERARY_VERSION_CONFLICT", exception.Code);
        Assert.Equal(1, exception.CurrentVersion);
    }

    [Fact]
    public async Task ReplaceAsync_WhenItineraryMissingAndVersionNotZero_ThrowsConflictWithVersionZero()
    {
        var fixture = new ItineraryServiceFixture();

        var exception = await Assert.ThrowsAsync<TravelItineraryVersionConflictException>(() => fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(3), Ct));

        Assert.Equal(0, exception.CurrentVersion);
    }

    [Fact]
    public async Task ReplaceAsync_WhenInsertLosesUniqueIndexRace_ThrowsVersionConflict()
    {
        var fixture = new ItineraryServiceFixture();
        fixture.ItineraryRepository.Setup(item => item.AddAsync(It.IsAny<TravelItinerary>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        await Assert.ThrowsAsync<TravelItineraryVersionConflictException>(() => fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct));
    }

    [Fact]
    public async Task ReplaceAsync_WhenStoreRejectsReplace_ThrowsVersionConflict()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();
        fixture.ItineraryRepository.Setup(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), It.IsAny<long>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        await Assert.ThrowsAsync<TravelItineraryVersionConflictException>(() => fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(1), Ct));
    }

    [Fact]
    public async Task ReplaceAsync_WhenLegHasNoGeometryAndNoRouteSource_RoutesLegViaGeoService()
    {
        var fixture = new ItineraryServiceFixture();

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct);

        var leg = Assert.Single(result.Legs);
        Assert.Equal("geometry", leg.Geometry);
        Assert.Equal(RouteSource.FossgisOsrm, leg.RouteSource);
        Assert.Equal(1234, leg.DistanceMeters);
        Assert.Equal(600, leg.DurationSeconds);
    }

    [Theory]
    [InlineData(RouteSource.GreatCircle)]
    [InlineData(RouteSource.Straight)]
    public async Task ReplaceAsync_WhenLegHasComputedSourceButNoGeometry_RoutesLegViaGeoService(RouteSource routeSource)
    {
        var fixture = new ItineraryServiceFixture();

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0, routeSource), Ct);

        var leg = Assert.Single(result.Legs);
        Assert.Equal("geometry", leg.Geometry);
        Assert.Equal(1234, leg.DistanceMeters);
    }

    [Fact]
    public async Task ReplaceAsync_WhenGeoServiceFails_KeepsStraightWithoutError()
    {
        var fixture = new ItineraryServiceFixture();
        fixture.GeoService.Setup(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new GeoProviderException("down"));

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct);

        var leg = Assert.Single(result.Legs);
        Assert.Equal(RouteSource.Straight, leg.RouteSource);
        Assert.Null(leg.Geometry);
    }

    [Fact]
    public async Task ReplaceAsync_WhenGeoServiceThrows_KeepsStraightWithoutError()
    {
        var fixture = new ItineraryServiceFixture();
        fixture.GeoService.Setup(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException());

        var result = await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0), Ct);

        Assert.Equal(RouteSource.Straight, Assert.Single(result.Legs).RouteSource);
    }

    [Theory]
    [InlineData(RouteSource.Manual, null)]
    [InlineData(null, "abc")]
    public async Task ReplaceAsync_WhenLegAlreadyHasRouteOrSource_DoesNotCallGeoService(RouteSource? routeSource, string? geometry)
    {
        var fixture = new ItineraryServiceFixture();

        await fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, ReplaceRequest(0, routeSource, geometry), Ct);

        fixture.GeoService.Verify(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ReplaceAsync_WhenRequestIsInvalid_ThrowsValidationAfterAccessCheck()
    {
        var fixture = new ItineraryServiceFixture();
        var request = ReplaceRequest(0) with { Stops = [StopInput(StopA, "")] };

        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => fixture.CreateService().ReplaceAsync(fixture.OwnerId, fixture.Event.Id, request, Ct));
    }

    [Fact]
    public async Task CreateStopAsync_WhenItineraryExists_AddsStopAndIncrementsVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().CreateStopAsync(fixture.OwnerId, fixture.Event.Id, new UpsertStopRequest(1, StopInput(null, "Hotel")), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal(3, result.Stops.Count);
    }

    [Fact]
    public async Task CreateStopAsync_WhenNoItineraryAndVersionZero_CreatesItineraryAtVersionOne()
    {
        var fixture = new ItineraryServiceFixture();

        var result = await fixture.CreateService().CreateStopAsync(fixture.OwnerId, fixture.Event.Id, new UpsertStopRequest(0, StopInput(null, "Hotel")), Ct);

        Assert.Equal(1, result.Version);
        Assert.Single(result.Stops);
    }

    [Fact]
    public async Task CreateStopAsync_WhenIdAlreadyExists_ThrowsValidation()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => fixture.CreateService().CreateStopAsync(fixture.OwnerId, fixture.Event.Id, new UpsertStopRequest(1, StopInput(StopA, "Dup")), Ct));
    }

    [Fact]
    public async Task UpdateStopAsync_WhenStopExists_ReplacesItUsingRouteId()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().UpdateStopAsync(fixture.OwnerId, fixture.Event.Id, StopA, new UpsertStopRequest(1, StopInput(Guid.NewGuid(), "Renamed")), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal("Renamed", result.Stops.Single(item => item.Id == StopA).Name);
        Assert.Equal(2, result.Stops.Count);
    }

    [Fact]
    public async Task UpdateStopAsync_WhenStopIdIsUnknown_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().UpdateStopAsync(fixture.OwnerId, fixture.Event.Id, Guid.NewGuid(), new UpsertStopRequest(1, StopInput(null, "X")), Ct));
    }

    [Fact]
    public async Task UpdateLegAsync_WhenLegIdIsUnknown_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().UpdateLegAsync(fixture.OwnerId, fixture.Event.Id, Guid.NewGuid(), new UpsertLegRequest(1, LegInput(null, StopA, StopB)), Ct));
    }

    [Fact]
    public async Task UpdatePlaceAsync_WhenPlaceIdIsUnknown_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().UpdatePlaceAsync(fixture.OwnerId, fixture.Event.Id, Guid.NewGuid(), new UpsertPlaceRequest(1, PlaceInput(null)), Ct));
    }

    [Fact]
    public async Task UpdatePlaceAsync_WhenPlaceExists_UpdatesAndIncrementsVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().UpdatePlaceAsync(fixture.OwnerId, fixture.Event.Id, PlaceId, new UpsertPlaceRequest(1, PlaceInput(null) with { Name = "Updated" }), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal("Updated", Assert.Single(result.Places).Name);
    }

    [Fact]
    public async Task CreateLegAsync_WhenValid_AddsLegAndIncrementsVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().CreateLegAsync(fixture.OwnerId, fixture.Event.Id, new UpsertLegRequest(1, LegInput(null, StopB, StopA)), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal(2, result.Legs.Count);
    }

    [Fact]
    public async Task CreatePlaceAsync_WhenValid_AddsPlaceAndIncrementsVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().CreatePlaceAsync(fixture.OwnerId, fixture.Event.Id, new UpsertPlaceRequest(1, PlaceInput(null, StopA)), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal(2, result.Places.Count);
    }

    [Fact]
    public async Task DeleteStopAsync_WhenStopHasLegsAndNoCascade_ThrowsStopHasLegs()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var exception = await Assert.ThrowsAsync<TravelCalendarConflictException>(() => fixture.CreateService().DeleteStopAsync(fixture.OwnerId, fixture.Event.Id, StopA, false, new DeleteItineraryItemRequest(1), Ct));

        Assert.Equal("TRAVEL_ITINERARY_STOP_HAS_LEGS", exception.Code);
    }

    [Fact]
    public async Task DeleteStopAsync_WhenCascade_RemovesStopLegsAndClearsPlaceReference()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().DeleteStopAsync(fixture.OwnerId, fixture.Event.Id, StopB, true, new DeleteItineraryItemRequest(1), Ct);

        Assert.Equal(2, result.Version);
        Assert.Empty(result.Legs);
        Assert.Single(result.Stops);
        Assert.Null(Assert.Single(result.Places).NearStopId);
    }

    [Fact]
    public async Task DeleteStopAsync_WhenVersionIsStale_ThrowsVersionConflict()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelItineraryVersionConflictException>(() => fixture.CreateService().DeleteStopAsync(fixture.OwnerId, fixture.Event.Id, StopA, true, new DeleteItineraryItemRequest(0), Ct));
    }

    [Fact]
    public async Task DeleteLegAsync_WhenLegExists_RemovesLeg()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().DeleteLegAsync(fixture.OwnerId, fixture.Event.Id, LegAB, new DeleteItineraryItemRequest(1), Ct);

        Assert.Empty(result.Legs);
        Assert.Equal(2, result.Version);
    }

    [Fact]
    public async Task DeletePlaceAsync_WhenPlaceIdIsUnknown_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().DeletePlaceAsync(fixture.OwnerId, fixture.Event.Id, Guid.NewGuid(), new DeleteItineraryItemRequest(1), Ct));
    }

    [Fact]
    public async Task DeletePlaceAsync_WhenPlaceExists_RemovesPlace()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().DeletePlaceAsync(fixture.OwnerId, fixture.Event.Id, PlaceId, new DeleteItineraryItemRequest(1), Ct);

        Assert.Empty(result.Places);
    }

    [Fact]
    public async Task ReorderStopsAsync_WhenListIsComplete_RenumbersStops()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        var result = await fixture.CreateService().ReorderStopsAsync(fixture.OwnerId, fixture.Event.Id, new ReorderStopsRequest(1, [StopB, StopA]), Ct);

        Assert.Equal(2, result.Version);
        Assert.Equal([StopB, StopA], result.Stops.Select(item => item.Id));
    }

    [Fact]
    public async Task ReorderStopsAsync_WhenListMissesAStop_ThrowsValidation()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => fixture.CreateService().ReorderStopsAsync(fixture.OwnerId, fixture.Event.Id, new ReorderStopsRequest(1, [StopA]), Ct));
    }

    [Fact]
    public async Task ComputeLegRouteAsync_WhenRouteSucceeds_StoresRouteAndIncrementsVersion()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();
        fixture.GeoService.Setup(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RoutePreviewResponse(RouteSource.GreatCircle, 5000, 300, "arc", false, null));

        var result = await fixture.CreateService().ComputeLegRouteAsync(fixture.OwnerId, fixture.Event.Id, LegAB, new ComputeLegRouteRequest(1), Ct);

        var leg = Assert.Single(result.Legs);
        Assert.Equal((RouteSource.GreatCircle, 5000, 300, "arc"), (leg.RouteSource, leg.DistanceMeters, leg.DurationSeconds, leg.Geometry));
        Assert.Equal(2, result.Version);
    }

    [Fact]
    public async Task ComputeLegRouteAsync_WhenRouteFails_ThrowsUpstreamErrorAndWritesNothing()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();
        fixture.GeoService.Setup(item => item.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new GeoProviderException("down"));
        fixture.ItineraryRepository.Invocations.Clear();

        await Assert.ThrowsAsync<GeoProviderException>(() => fixture.CreateService().ComputeLegRouteAsync(fixture.OwnerId, fixture.Event.Id, LegAB, new ComputeLegRouteRequest(1), Ct));

        fixture.ItineraryRepository.Verify(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), It.IsAny<long>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ComputeLegRouteAsync_WhenLegIsUnknown_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        await fixture.SeedAsync();

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().ComputeLegRouteAsync(fixture.OwnerId, fixture.Event.Id, Guid.NewGuid(), new ComputeLegRouteRequest(1), Ct));
    }

    [Fact]
    public async Task ValidateAsync_WhenInputIsStructurallyValid_ReturnsAnalysisWithoutWriting()
    {
        var fixture = new ItineraryServiceFixture();
        var request = new ValidateItineraryRequest(
            [StopInput(StopA, "Home"), StopInput(StopB, "Airport")],
            [],
            []);

        var result = await fixture.CreateService().ValidateAsync(fixture.OwnerId, fixture.Event.Id, request, Ct);

        Assert.Contains(result.Warnings, item => item.Code == WarningCode.MissingLeg);
        Assert.NotEmpty(result.Timeline);
        fixture.ItineraryRepository.Verify(item => item.AddAsync(It.IsAny<TravelItinerary>(), It.IsAny<CancellationToken>()), Times.Never);
        fixture.ItineraryRepository.Verify(item => item.ReplaceAsync(It.IsAny<TravelItinerary>(), It.IsAny<long>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ValidateAsync_WhenCallerIsAcceptedParticipant_IsAllowed()
    {
        var fixture = new ItineraryServiceFixture();
        var guest = fixture.AddParticipant(TravelParticipantStatus.Accepted);

        var result = await fixture.CreateService().ValidateAsync(guest, fixture.Event.Id, new ValidateItineraryRequest([], [], []), Ct);

        Assert.Empty(result.Warnings);
    }

    [Fact]
    public async Task ValidateAsync_WhenCallerHasNotAccepted_ThrowsNotFound()
    {
        var fixture = new ItineraryServiceFixture();
        var guest = fixture.AddParticipant(TravelParticipantStatus.Pending);

        await Assert.ThrowsAsync<TravelCalendarNotFoundException>(() => fixture.CreateService().ValidateAsync(guest, fixture.Event.Id, new ValidateItineraryRequest([], [], []), Ct));
    }

    [Fact]
    public async Task ValidateAsync_WhenLegReferencesUnknownStop_ThrowsValidation()
    {
        var fixture = new ItineraryServiceFixture();
        var request = new ValidateItineraryRequest([StopInput(StopA, "Home")], [LegInput(null, StopA, StopB)], []);

        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => fixture.CreateService().ValidateAsync(fixture.OwnerId, fixture.Event.Id, request, Ct));
    }
}
