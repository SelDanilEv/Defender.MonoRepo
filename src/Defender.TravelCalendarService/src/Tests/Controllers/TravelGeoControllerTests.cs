using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Domain.Exceptions;
using Defender.TravelCalendarService.WebApi.Controllers.V1;
using Microsoft.AspNetCore.Mvc;
using Moq;

namespace Defender.TravelCalendarService.Tests.Controllers;

public class TravelGeoControllerTests
{
    private readonly Mock<IGeoSearchService> search = new();
    private readonly Mock<IGeoRouteService> routes = new();
    private readonly TravelGeoController controller;

    public TravelGeoControllerTests() => controller = new TravelGeoController(search.Object, routes.Object);

    private static GeoSearchResultDto Result() => new("Name", null, new GeoPointDto(1, 2), null, null, null, null, null, StopKind.Other, null, "photon");

    private static RoutePreviewResponse Response() => new(RouteSource.Straight, 1, 2, "abc", true, null);

    [Fact]
    public async Task Search_WhenValid_ReturnsOkWithDefaultsAndNonAutocompleteRequest()
    {
        GeoSearchRequest? captured = null;
        search.Setup(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()))
            .Callback<GeoSearchRequest, CancellationToken>((request, _) => captured = request).ReturnsAsync([Result()]);

        var action = await controller.Search("  warsaw ", null, null, null, null, null, CancellationToken.None);

        Assert.IsType<OkObjectResult>(action.Result);
        Assert.Equal(new GeoSearchRequest("warsaw", null, null, 5, "en", false), captured);
    }

    [Fact]
    public async Task Search_WhenAllParametersProvided_PassesThemThrough()
    {
        GeoSearchRequest? captured = null;
        search.Setup(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()))
            .Callback<GeoSearchRequest, CancellationToken>((request, _) => captured = request).ReturnsAsync([]);

        await controller.Search("tbilisi", 41.7, 44.8, 10, "DE", false, CancellationToken.None);

        Assert.Equal(new GeoSearchRequest("tbilisi", 41.7, 44.8, 10, "de", false), captured);
    }

    [Fact]
    public async Task Search_WhenAutocompleteIsTrue_PassesFlagToService()
    {
        GeoSearchRequest? captured = null;
        search.Setup(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()))
            .Callback<GeoSearchRequest, CancellationToken>((request, _) => captured = request).ReturnsAsync([]);

        await controller.Search("tbilisi", null, null, null, null, true, CancellationToken.None);

        Assert.True(captured?.Autocomplete);
    }

    [Fact]
    public void Search_WhenInspected_DeclaresOptionalAutocompleteDefaultingToFalse()
    {
        var autocomplete = typeof(TravelGeoController).GetMethod(nameof(TravelGeoController.Search))!
            .GetParameters()
            .SingleOrDefault(parameter => parameter.Name == "autocomplete");

        Assert.NotNull(autocomplete);
        Assert.True(autocomplete!.HasDefaultValue);
        Assert.Null(autocomplete.DefaultValue);
    }

    [Theory]
    [InlineData(null, null, null, null)]
    [InlineData("a", null, null, null)]
    [InlineData(" a ", null, null, null)]
    [InlineData("ok", null, null, 0)]
    [InlineData("ok", null, null, 11)]
    [InlineData("ok", 10.0, null, null)]
    [InlineData("ok", null, 10.0, null)]
    [InlineData("ok", 91.0, 10.0, null)]
    [InlineData("ok", 10.0, -181.0, null)]
    public async Task Search_WhenInvalid_ThrowsValidationException(string? q, double? lat, double? lon, int? limit)
    {
        var exception = await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Search(q, lat, lon, limit, null, null, CancellationToken.None));

        Assert.Equal("TRAVEL_GEO_INVALID_REQUEST", exception.Code);
    }

    [Fact]
    public async Task Search_WhenQueryLongerThan200_ThrowsValidationException()
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Search(new string('a', 201), null, null, null, null, null, CancellationToken.None));
    }

    [Fact]
    public async Task Reverse_WhenNothingFound_ReturnsNotFound()
    {
        search.Setup(s => s.ReverseAsync(1, 2, "en", It.IsAny<CancellationToken>())).ReturnsAsync((GeoSearchResultDto?)null);

        var action = await controller.Reverse(1, 2, CancellationToken.None);

        Assert.IsType<NotFoundResult>(action.Result);
    }

    [Fact]
    public async Task Reverse_WhenFound_ReturnsOkWithResult()
    {
        var result = Result();
        search.Setup(s => s.ReverseAsync(1, 2, "en", It.IsAny<CancellationToken>())).ReturnsAsync(result);

        var action = await controller.Reverse(1, 2, CancellationToken.None);

        Assert.Same(result, Assert.IsType<OkObjectResult>(action.Result).Value);
    }

    [Theory]
    [InlineData(null, 2.0)]
    [InlineData(1.0, null)]
    [InlineData(-90.1, 0.0)]
    [InlineData(0.0, 180.1)]
    [InlineData(double.NaN, 0.0)]
    public async Task Reverse_WhenInvalidCoordinates_ThrowsValidationException(double? lat, double? lng)
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Reverse(lat, lng, CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenValid_ReturnsOkWithResponse()
    {
        var request = new RoutePreviewRequest(TransportMode.Car, [new GeoPointDto(1, 2), new GeoPointDto(3, 4)], null);
        var response = Response();
        routes.Setup(r => r.PreviewAsync(request, It.IsAny<CancellationToken>())).ReturnsAsync(response);

        var action = await controller.Route(request, CancellationToken.None);

        Assert.Same(response, Assert.IsType<OkObjectResult>(action.Result).Value);
    }

    [Fact]
    public async Task Route_WhenTwentyFivePoints_IsAccepted()
    {
        var points = Enumerable.Range(0, 25).Select(i => new GeoPointDto(i, i)).ToList();
        routes.Setup(r => r.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync(Response());

        var action = await controller.Route(new RoutePreviewRequest(TransportMode.Walk, points, null), CancellationToken.None);

        Assert.IsType<OkObjectResult>(action.Result);
    }

    [Fact]
    public async Task Route_WhenOnePoint_ThrowsValidationException()
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Route(new RoutePreviewRequest(TransportMode.Car, [new GeoPointDto(1, 2)], null), CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenTwentySixPoints_ThrowsValidationException()
    {
        var points = Enumerable.Range(0, 26).Select(i => new GeoPointDto(i, i)).ToList();

        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Route(new RoutePreviewRequest(TransportMode.Car, points, null), CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenPointsNull_ThrowsValidationException()
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Route(new RoutePreviewRequest(TransportMode.Car, null!, null), CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenCoordinateOutOfRange_ThrowsValidationException()
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Route(new RoutePreviewRequest(TransportMode.Car, [new GeoPointDto(1, 2), new GeoPointDto(91, 4)], null), CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenModeUndefined_ThrowsValidationException()
    {
        await Assert.ThrowsAsync<TravelCalendarValidationException>(() => controller.Route(new RoutePreviewRequest((TransportMode)99, [new GeoPointDto(1, 2), new GeoPointDto(3, 4)], null), CancellationToken.None));
    }

    [Fact]
    public async Task Route_WhenProviderFails_PropagatesGeoProviderException()
    {
        routes.Setup(r => r.PreviewAsync(It.IsAny<RoutePreviewRequest>(), It.IsAny<CancellationToken>())).ThrowsAsync(new GeoProviderException("down"));

        var exception = await Assert.ThrowsAsync<GeoProviderException>(() => controller.Route(new RoutePreviewRequest(TransportMode.Car, [new GeoPointDto(1, 2), new GeoPointDto(3, 4)], null), CancellationToken.None));

        Assert.Equal("TRAVEL_GEO_UPSTREAM_FAILED", exception.Code);
    }
}
