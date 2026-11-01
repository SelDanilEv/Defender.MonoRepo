using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class FossgisOsrmClientTests
{
    private static readonly GeoPointDto Start = new(52.2297, 21.0122);
    private static readonly GeoPointDto End = new(52.1657, 20.9671);

    private static string RouteJson() =>
        System.Text.Json.JsonSerializer.Serialize(new
        {
            code = "Ok",
            routes = new[] { new { distance = 12345.6, duration = 901.2, geometry = Polyline6.Encode([Start, End]) } }
        });

    private static FossgisOsrmClient Create(StubHttpMessageHandler handler, FakeGeoClock? clock = null) =>
        new(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(GeoTestSupport.Options()), new GeoRateLimiters(clock ?? new FakeGeoClock()));

    [Theory]
    [InlineData(RoutedProfile.Car, "routed-car")]
    [InlineData(RoutedProfile.Bike, "routed-bike")]
    [InlineData(RoutedProfile.Foot, "routed-foot")]
    public async Task RouteAsync_WhenCalled_BuildsExactUrlAndUserAgent(RoutedProfile profile, string segment)
    {
        var handler = StubHttpMessageHandler.Json(RouteJson());

        await Create(handler).RouteAsync(profile, [Start, End], CancellationToken.None);

        var request = Assert.Single(handler.Requests);
        Assert.Equal($"https://routing.openstreetmap.de/{segment}/route/v1/driving/21.0122,52.2297;20.9671,52.1657?overview=full&geometries=polyline6", request.Uri.AbsoluteUri);
        Assert.Equal(GeoTestSupport.UserAgent, request.UserAgent);
    }

    [Fact]
    public async Task RouteAsync_WhenResponseOk_ParsesDistanceDurationAndGeometry()
    {
        var path = await Create(StubHttpMessageHandler.Json(RouteJson())).RouteAsync(RoutedProfile.Car, [Start, End], CancellationToken.None);

        Assert.Equal(12346, path.DistanceMeters);
        Assert.Equal(901, path.DurationSeconds);
        Assert.Equal(2, path.Points.Count);
        Assert.Equal(Start.Lat, path.Points[0].Lat, 6);
    }

    [Fact]
    public async Task RouteAsync_WhenMultiplePoints_JoinsAllCoordinates()
    {
        var handler = StubHttpMessageHandler.Json(RouteJson());

        await Create(handler).RouteAsync(RoutedProfile.Car, [Start, End, Start], CancellationToken.None);

        Assert.Contains("21.0122,52.2297;20.9671,52.1657;21.0122,52.2297?", handler.Requests[0].Uri.AbsoluteUri);
    }

    [Fact]
    public async Task RouteAsync_WhenNoRoute_ThrowsGeoProviderException()
    {
        var handler = StubHttpMessageHandler.Json("""{"code":"NoRoute","routes":[]}""");

        await Assert.ThrowsAsync<GeoProviderException>(() => Create(handler).RouteAsync(RoutedProfile.Car, [Start, End], CancellationToken.None));
    }

    [Fact]
    public async Task RouteAsync_WhenCalledTwice_WaitsOneSecondBetweenRequests()
    {
        var clock = new FakeGeoClock();
        var client = Create(StubHttpMessageHandler.Json(RouteJson()), clock);

        await client.RouteAsync(RoutedProfile.Car, [Start, End], CancellationToken.None);
        await client.RouteAsync(RoutedProfile.Car, [Start, End], CancellationToken.None);

        Assert.Equal([TimeSpan.FromSeconds(1)], clock.Delays);
    }
}
