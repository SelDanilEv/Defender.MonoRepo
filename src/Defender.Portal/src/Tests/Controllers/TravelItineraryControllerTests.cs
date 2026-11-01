using Defender.Common.Attributes;
using Defender.Common.Consts;
using Defender.Portal.Application.Common.Interfaces.Wrappers;
using Defender.Portal.Application.DTOs.TravelCalendar;
using Defender.Portal.Application.Models.ApiRequests.TravelCalendar;
using Defender.Portal.Infrastructure.Clients.TravelCalendar;
using Defender.Portal.WebUI.Controllers.V1;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

namespace Defender.Portal.Tests.Controllers;

public sealed class TravelItineraryControllerTests
{
    [Fact]
    public void Controller_WhenInspected_UsesTravelCalendarRouteAndUserRole()
    {
        var type = typeof(TravelItineraryController);
        var route = type.GetCustomAttributes(typeof(RouteAttribute), inherit: true).Cast<RouteAttribute>().Single();
        var auth = type.GetCustomAttributes(typeof(AuthAttribute), inherit: true).Cast<AuthAttribute>().Single();

        Assert.Equal("api/travelcalendar", route.Template);
        Assert.Equal(Roles.User, auth.Roles);
        Assert.NotNull(type.GetCustomAttributes(typeof(ApiControllerAttribute), inherit: true).SingleOrDefault());
    }

    [Fact]
    public void Controller_WhenInspected_MapsAllItineraryAndGeoRoutes()
    {
        var routes = typeof(TravelItineraryController)
            .GetMethods()
            .SelectMany(method => method
                .GetCustomAttributes(typeof(HttpMethodAttribute), inherit: false)
                .Cast<HttpMethodAttribute>()
                .Select(attribute => $"{attribute.HttpMethods.Single()} {attribute.Template}"))
            .ToHashSet(StringComparer.Ordinal);

        var expected = new HashSet<string>(StringComparer.Ordinal)
        {
            "GET events/{eventId:guid}/itinerary",
            "PUT events/{eventId:guid}/itinerary",
            "POST events/{eventId:guid}/itinerary/validate",
            "POST events/{eventId:guid}/itinerary/stops",
            "PUT events/{eventId:guid}/itinerary/stops/{stopId:guid}",
            "DELETE events/{eventId:guid}/itinerary/stops/{stopId:guid}",
            "POST events/{eventId:guid}/itinerary/stops/reorder",
            "POST events/{eventId:guid}/itinerary/legs",
            "PUT events/{eventId:guid}/itinerary/legs/{legId:guid}",
            "DELETE events/{eventId:guid}/itinerary/legs/{legId:guid}",
            "POST events/{eventId:guid}/itinerary/legs/{legId:guid}/route",
            "POST events/{eventId:guid}/itinerary/places",
            "PUT events/{eventId:guid}/itinerary/places/{placeId:guid}",
            "DELETE events/{eventId:guid}/itinerary/places/{placeId:guid}",
            "GET geo/search",
            "GET geo/reverse",
            "POST geo/route",
        };

        Assert.Equal(expected, routes);
    }

    [Fact]
    public async Task Actions_WhenCalled_ForwardPathsBodiesQueriesAndStatuses()
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Strict);
        var cancellationToken = new CancellationTokenSource().Token;
        var eventId = Guid.NewGuid();
        var stopId = Guid.NewGuid();
        var legId = Guid.NewGuid();
        var placeId = Guid.NewGuid();
        var itinerary = CreateItinerary(eventId);
        var replace = new ReplaceItineraryRequest(10, "Europe/Warsaw", [], [], []);
        var validate = new ValidateItineraryRequest([], [], []);
        var stopRequest = new UpsertStopRequest(11, new ItineraryStopInput(stopId, 0, "Airport", StopKind.Airport, new GeoPointDto(52.1, 21.0), null, "Europe/Warsaw", null, null, null, null));
        var reorder = new ReorderStopsRequest(12, [stopId]);
        var legRequest = new UpsertLegRequest(13, new ItineraryLegInput(legId, stopId, Guid.NewGuid(), TransportMode.Train, null, null, null, null, null, null, null, null, null, null, null, null, LegStatus.Planned, null));
        var routeRequest = new ComputeLegRouteRequest(14);
        var previewRequest = new RoutePreviewRequest(TransportMode.Car, [new GeoPointDto(52.2, 21.0), new GeoPointDto(52.3, 21.1)], null);
        var placeRequest = new UpsertPlaceRequest(15, new ItineraryPlaceInput(placeId, "Old Town", new GeoPointDto(52.2, 21.0), "sight", stopId, null, null, true, false, null, null));
        var deleteRequest = new DeleteItineraryItemRequest(16);
        var searchResponse = new[] { new GeoSearchResultDto("Warsaw", null, new GeoPointDto(52.2, 21.0), "Poland", "Warsaw", null, null, null, StopKind.City, "Europe/Warsaw", "photon") };
        var reverseResponse = searchResponse[0];
        var routeResponse = new RoutePreviewResponse(RouteSource.Straight, 100, 60, "_abc", true, null);
        var validationResponse = new ValidateItineraryResponseDto([], [], new ItineraryTotalsDto(0, 0, 0, 0, [], []));

        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Get, $"/events/{eventId}/itinerary", null, cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Put, $"/events/{eventId}/itinerary", It.Is<object>(request => ReferenceEquals(request, replace)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<ValidateItineraryResponseDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/validate", It.Is<object>(request => ReferenceEquals(request, validate)), cancellationToken)).ReturnsAsync(validationResponse);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/stops", It.Is<object>(request => ReferenceEquals(request, stopRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Put, $"/events/{eventId}/itinerary/stops/{stopId}", It.Is<object>(request => ReferenceEquals(request, stopRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"/events/{eventId}/itinerary/stops/{stopId}?cascade=false", It.Is<object>(request => ReferenceEquals(request, deleteRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"/events/{eventId}/itinerary/stops/{stopId}?cascade=true", It.Is<object>(request => ReferenceEquals(request, deleteRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/stops/reorder", It.Is<object>(request => ReferenceEquals(request, reorder)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/legs", It.Is<object>(request => ReferenceEquals(request, legRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Put, $"/events/{eventId}/itinerary/legs/{legId}", It.Is<object>(request => ReferenceEquals(request, legRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"/events/{eventId}/itinerary/legs/{legId}", It.Is<object>(request => ReferenceEquals(request, deleteRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/legs/{legId}/route", It.Is<object>(request => ReferenceEquals(request, routeRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Post, $"/events/{eventId}/itinerary/places", It.Is<object>(request => ReferenceEquals(request, placeRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Put, $"/events/{eventId}/itinerary/places/{placeId}", It.Is<object>(request => ReferenceEquals(request, placeRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Delete, $"/events/{eventId}/itinerary/places/{placeId}", It.Is<object>(request => ReferenceEquals(request, deleteRequest)), cancellationToken)).ReturnsAsync(itinerary);
        wrapper.Setup(item => item.SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, "/geo/search?q=Warsaw%20%26%20Tbilisi&lat=52.2&lon=21&limit=4&lang=pl", null, cancellationToken)).ReturnsAsync(searchResponse);
        wrapper.Setup(item => item.SendAsync<GeoSearchResultDto>(HttpMethod.Get, "/geo/reverse?lat=52.2&lng=21", null, cancellationToken)).ReturnsAsync(reverseResponse);
        wrapper.Setup(item => item.SendAsync<RoutePreviewResponse>(HttpMethod.Post, "/geo/route", It.Is<object>(request => ReferenceEquals(request, previewRequest)), cancellationToken)).ReturnsAsync(routeResponse);

        var sut = new TravelItineraryController(wrapper.Object);

        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.GetItinerary(eventId, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.ReplaceItinerary(eventId, replace, cancellationToken)).Value);
        Assert.Same(validationResponse, Assert.IsType<OkObjectResult>(await sut.ValidateItinerary(eventId, validate, cancellationToken)).Value);
        Assert.Equal(StatusCodes.Status201Created, Assert.IsType<ObjectResult>(await sut.CreateStop(eventId, stopRequest, cancellationToken)).StatusCode);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.UpdateStop(eventId, stopId, stopRequest, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.DeleteStop(eventId, stopId, deleteRequest, cancellationToken: cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.DeleteStop(eventId, stopId, deleteRequest, true, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.ReorderStops(eventId, reorder, cancellationToken)).Value);
        Assert.Equal(StatusCodes.Status201Created, Assert.IsType<ObjectResult>(await sut.CreateLeg(eventId, legRequest, cancellationToken)).StatusCode);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.UpdateLeg(eventId, legId, legRequest, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.DeleteLeg(eventId, legId, deleteRequest, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.ComputeLegRoute(eventId, legId, routeRequest, cancellationToken)).Value);
        Assert.Equal(StatusCodes.Status201Created, Assert.IsType<ObjectResult>(await sut.CreatePlace(eventId, placeRequest, cancellationToken)).StatusCode);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.UpdatePlace(eventId, placeId, placeRequest, cancellationToken)).Value);
        Assert.Same(itinerary, Assert.IsType<OkObjectResult>(await sut.DeletePlace(eventId, placeId, deleteRequest, cancellationToken)).Value);
        Assert.Same(searchResponse, Assert.IsType<OkObjectResult>(await sut.SearchGeo("Warsaw & Tbilisi", 52.2, 21.0, 4, "pl", null, cancellationToken)).Value);
        Assert.Same(reverseResponse, Assert.IsType<OkObjectResult>(await sut.ReverseGeo(52.2, 21.0, cancellationToken)).Value);
        Assert.Same(routeResponse, Assert.IsType<OkObjectResult>(await sut.PreviewRoute(previewRequest, cancellationToken)).Value);

        wrapper.VerifyAll();
    }

    [Fact]
    public async Task ReplaceItinerary_WhenVersionConflict_ReturnsUpstreamCodeAndCurrentVersion()
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Strict);
        var eventId = Guid.NewGuid();
        var request = new ReplaceItineraryRequest(10, null, [], [], []);
        var exception = new TravelCalendarUpstreamException(409, "TRAVEL_ITINERARY_VERSION_CONFLICT", "stale itinerary");
        exception.Data["currentVersion"] = 13L;
        wrapper
            .Setup(item => item.SendAsync<TravelItineraryDto>(HttpMethod.Put, $"/events/{eventId}/itinerary", It.Is<object>(body => ReferenceEquals(body, request)), It.IsAny<CancellationToken>()))
            .ThrowsAsync(exception);
        var sut = new TravelItineraryController(wrapper.Object);

        var result = await sut.ReplaceItinerary(eventId, request);

        var response = Assert.IsType<ObjectResult>(result);
        Assert.Equal(409, response.StatusCode);
        var problem = Assert.IsType<ProblemDetails>(response.Value);
        Assert.Equal(409, problem.Status);
        Assert.Equal("TRAVEL_ITINERARY_VERSION_CONFLICT", problem.Extensions["code"]);
        Assert.Equal(13L, problem.Extensions["currentVersion"]);
    }

    [Fact]
    public async Task SearchGeo_WhenOptionalQueryValuesAreOmitted_ForwardsOnlyRequiredQuery()
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Strict);
        wrapper
            .Setup(item => item.SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, "/geo/search?q=Warsaw", null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<GeoSearchResultDto>());
        var sut = new TravelItineraryController(wrapper.Object);

        var result = await sut.SearchGeo("Warsaw", null, null, null, null);

        Assert.Empty(Assert.IsAssignableFrom<IReadOnlyList<GeoSearchResultDto>>(Assert.IsType<OkObjectResult>(result).Value));
        wrapper.VerifyAll();
    }

    [Fact]
    public void SearchGeo_WhenInspected_DeclaresOptionalAutocompleteDefaultingToFalse()
    {
        var autocomplete = typeof(TravelItineraryController).GetMethod(nameof(TravelItineraryController.SearchGeo))!
            .GetParameters()
            .SingleOrDefault(parameter => parameter.Name == "autocomplete");

        Assert.NotNull(autocomplete);
        Assert.True(autocomplete!.HasDefaultValue);
        Assert.Null(autocomplete.DefaultValue);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task SearchGeo_WhenAutocompleteIsSpecified_ForwardsItsValue(bool autocomplete)
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Strict);
        wrapper
            .Setup(item => item.SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, $"/geo/search?q=Warsaw&autocomplete={autocomplete.ToString().ToLowerInvariant()}", null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<GeoSearchResultDto>());
        var sut = new TravelItineraryController(wrapper.Object);

        var result = await sut.SearchGeo("Warsaw", null, null, null, null, autocomplete);

        Assert.Empty(Assert.IsAssignableFrom<IReadOnlyList<GeoSearchResultDto>>(Assert.IsType<OkObjectResult>(result).Value));
        wrapper.VerifyAll();
    }

    private static TravelItineraryDto CreateItinerary(Guid eventId) => new(
        Guid.NewGuid(), eventId, Guid.NewGuid(), 2, "Europe/Warsaw", [], [], [], [], [], new ItineraryTotalsDto(0, 0, 0, 0, [], []), DateTimeOffset.UtcNow, DateTimeOffset.UtcNow);
}
