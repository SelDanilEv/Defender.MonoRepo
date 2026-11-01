using Defender.TravelCalendarService.Application.Geo;
using System.Reflection;
using Defender.Common.Interfaces;
using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.DTOs.Itinerary;
using Defender.TravelCalendarService.Application.Models.Requests.Itinerary;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.WebApi.Controllers.V1;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Moq;

namespace Defender.TravelCalendarService.Tests.Controllers;

public class TravelItineraryControllerTests
{
    private static readonly CancellationToken Ct = CancellationToken.None;
    private readonly Guid userId = Guid.NewGuid();
    private readonly Guid eventId = Guid.NewGuid();
    private readonly Mock<ITravelItineraryService> service = new();
    private readonly TravelItineraryDto dto = new(
        Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 4, null, [], [], [], [], [],
        new ItineraryTotalsDto(0, 0, 0, 0, [], []), DateTimeOffset.UnixEpoch, DateTimeOffset.UnixEpoch);

    private TravelItineraryController CreateController()
    {
        var account = new Mock<ICurrentAccountAccessor>();
        account.Setup(item => item.GetAccountId()).Returns(userId);
        return new TravelItineraryController(account.Object, service.Object);
    }

    private static ItineraryStopInput StopInput() => new(null, null, "A", StopKind.City, new GeoPointDto(1, 1), null, null, null, null, null, null);

    [Fact]
    public async Task Get_WhenCalled_PassesCurrentUserAndEventToService()
    {
        service.Setup(item => item.GetAsync(userId, eventId, Ct)).ReturnsAsync(dto);

        var result = await CreateController().Get(eventId, Ct);

        Assert.Same(dto, result);
    }

    [Fact]
    public async Task Replace_WhenCalled_ReturnsServiceResult()
    {
        var request = new ReplaceItineraryRequest(0, null, [], [], []);
        service.Setup(item => item.ReplaceAsync(userId, eventId, request, Ct)).ReturnsAsync(dto);

        Assert.Same(dto, await CreateController().Replace(eventId, request, Ct));
    }

    [Fact]
    public async Task Validate_WhenCalled_ReturnsServiceResult()
    {
        var request = new ValidateItineraryRequest([], [], []);
        var expected = new ItineraryValidationResultDto([], [], dto.Totals);
        service.Setup(item => item.ValidateAsync(userId, eventId, request, Ct)).ReturnsAsync(expected);

        Assert.Same(expected, await CreateController().Validate(eventId, request, Ct));
    }

    [Fact]
    public async Task CreateStop_WhenCalled_Returns201WithItinerary()
    {
        var request = new UpsertStopRequest(0, StopInput());
        service.Setup(item => item.CreateStopAsync(userId, eventId, request, Ct)).ReturnsAsync(dto);

        var result = await CreateController().CreateStop(eventId, request, Ct);

        var objectResult = Assert.IsType<ObjectResult>(result.Result);
        Assert.Equal(201, objectResult.StatusCode);
        Assert.Same(dto, objectResult.Value);
    }

    [Fact]
    public async Task CreateLeg_WhenCalled_Returns201WithItinerary()
    {
        var request = new UpsertLegRequest(0, new ItineraryLegInput(null, Guid.NewGuid(), Guid.NewGuid(), TransportMode.Bus, null, null, null, null, null, null, null, null, null, null, null, null, LegStatus.Idea, null));
        service.Setup(item => item.CreateLegAsync(userId, eventId, request, Ct)).ReturnsAsync(dto);

        var result = await CreateController().CreateLeg(eventId, request, Ct);

        Assert.Equal(201, Assert.IsType<ObjectResult>(result.Result).StatusCode);
    }

    [Fact]
    public async Task CreatePlace_WhenCalled_Returns201WithItinerary()
    {
        var request = new UpsertPlaceRequest(0, new ItineraryPlaceInput(null, "P", new GeoPointDto(1, 1), null, null, null, null, false, false, null, null));
        service.Setup(item => item.CreatePlaceAsync(userId, eventId, request, Ct)).ReturnsAsync(dto);

        var result = await CreateController().CreatePlace(eventId, request, Ct);

        Assert.Equal(201, Assert.IsType<ObjectResult>(result.Result).StatusCode);
    }

    [Fact]
    public async Task UpdateStop_WhenCalled_ForwardsRouteIdAndReturnsItinerary()
    {
        var stopId = Guid.NewGuid();
        var request = new UpsertStopRequest(2, StopInput());
        service.Setup(item => item.UpdateStopAsync(userId, eventId, stopId, request, Ct)).ReturnsAsync(dto);

        Assert.Same(dto, await CreateController().UpdateStop(eventId, stopId, request, Ct));
    }

    [Fact]
    public async Task DeleteStop_WhenCascadeIsOmittedByDefault_PassesFalse()
    {
        var stopId = Guid.NewGuid();
        var request = new DeleteItineraryItemRequest(3);
        service.Setup(item => item.DeleteStopAsync(userId, eventId, stopId, false, request, Ct)).ReturnsAsync(dto);

        await CreateController().DeleteStop(eventId, stopId, request, Ct);

        service.Verify(item => item.DeleteStopAsync(userId, eventId, stopId, false, request, Ct), Times.Once);
    }

    [Fact]
    public async Task DeleteStop_WhenCascadeIsTrue_PassesTrue()
    {
        var stopId = Guid.NewGuid();
        var request = new DeleteItineraryItemRequest(3);
        service.Setup(item => item.DeleteStopAsync(userId, eventId, stopId, true, request, Ct)).ReturnsAsync(dto);

        await CreateController().DeleteStop(eventId, stopId, request, Ct, cascade: true);

        service.Verify(item => item.DeleteStopAsync(userId, eventId, stopId, true, request, Ct), Times.Once);
    }

    [Fact]
    public async Task ReorderComputeRouteAndDeletes_WhenCalled_DelegateToService()
    {
        var id = Guid.NewGuid();
        var delete = new DeleteItineraryItemRequest(1);
        var reorder = new ReorderStopsRequest(1, [id]);
        var route = new ComputeLegRouteRequest(1);
        service.Setup(item => item.ReorderStopsAsync(userId, eventId, reorder, Ct)).ReturnsAsync(dto);
        service.Setup(item => item.ComputeLegRouteAsync(userId, eventId, id, route, Ct)).ReturnsAsync(dto);
        service.Setup(item => item.DeleteLegAsync(userId, eventId, id, delete, Ct)).ReturnsAsync(dto);
        service.Setup(item => item.DeletePlaceAsync(userId, eventId, id, delete, Ct)).ReturnsAsync(dto);
        var controller = CreateController();

        Assert.Same(dto, await controller.ReorderStops(eventId, reorder, Ct));
        Assert.Same(dto, await controller.ComputeLegRoute(eventId, id, route, Ct));
        Assert.Same(dto, await controller.DeleteLeg(eventId, id, delete, Ct));
        Assert.Same(dto, await controller.DeletePlace(eventId, id, delete, Ct));
    }

    [Theory]
    [InlineData(nameof(TravelItineraryController.DeleteStop), "stops/{stopId:guid}")]
    [InlineData(nameof(TravelItineraryController.DeleteLeg), "legs/{legId:guid}")]
    [InlineData(nameof(TravelItineraryController.DeletePlace), "places/{placeId:guid}")]
    public void DeleteActions_WhenInspected_UseHttpDeleteAndRequestRecordBodyParameter(string actionName, string template)
    {
        var method = typeof(TravelItineraryController).GetMethod(actionName)!;

        var verb = Assert.Single(method.GetCustomAttributes<HttpDeleteAttribute>());
        Assert.Equal(template, verb.Template);
        var bodyParameter = method.GetParameters().Single(parameter => parameter.ParameterType == typeof(DeleteItineraryItemRequest));
        Assert.Empty(bodyParameter.GetCustomAttributes<FromQueryAttribute>());
        Assert.Empty(bodyParameter.GetCustomAttributes<FromRouteAttribute>());
    }

    [Fact]
    public void DeleteStop_WhenInspected_ReadsCascadeFromQueryDefaultingToFalse()
    {
        var parameter = typeof(TravelItineraryController).GetMethod(nameof(TravelItineraryController.DeleteStop))!
            .GetParameters().Single(item => item.Name == "cascade");

        Assert.NotEmpty(parameter.GetCustomAttributes<FromQueryAttribute>());
        Assert.Equal(false, parameter.DefaultValue);
    }

    [Fact]
    public void Controller_WhenInspected_IsRoutedUnderEventItineraryBase()
    {
        var route = typeof(TravelItineraryController).GetCustomAttribute<RouteAttribute>()!;

        Assert.Equal("api/V1/travel-calendar/events/{eventId:guid}/itinerary", route.Template);
    }

    [Theory]
    [InlineData(nameof(TravelItineraryController.Get), "GET", null)]
    [InlineData(nameof(TravelItineraryController.Replace), "PUT", null)]
    [InlineData(nameof(TravelItineraryController.Validate), "POST", "validate")]
    [InlineData(nameof(TravelItineraryController.CreateStop), "POST", "stops")]
    [InlineData(nameof(TravelItineraryController.UpdateStop), "PUT", "stops/{stopId:guid}")]
    [InlineData(nameof(TravelItineraryController.ReorderStops), "POST", "stops/reorder")]
    [InlineData(nameof(TravelItineraryController.CreateLeg), "POST", "legs")]
    [InlineData(nameof(TravelItineraryController.UpdateLeg), "PUT", "legs/{legId:guid}")]
    [InlineData(nameof(TravelItineraryController.ComputeLegRoute), "POST", "legs/{legId:guid}/route")]
    [InlineData(nameof(TravelItineraryController.CreatePlace), "POST", "places")]
    [InlineData(nameof(TravelItineraryController.UpdatePlace), "PUT", "places/{placeId:guid}")]
    public void Actions_WhenInspected_MatchContractVerbAndPath(string actionName, string verb, string? template)
    {
        var attribute = typeof(TravelItineraryController).GetMethod(actionName)!.GetCustomAttributes<HttpMethodAttribute>().Single();

        Assert.Equal(verb, Assert.Single(attribute.HttpMethods));
        Assert.Equal(template, attribute.Template);
    }
}
