using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class TransitousClientTests
{
    private static readonly GeoPointDto Warsaw = new(52.2297, 21.0122);
    private static readonly GeoPointDto Krakow = new(50.0647, 19.945);
    private static readonly DateTimeOffset DepartAt = new(2026, 12, 10, 7, 55, 0, TimeSpan.FromHours(1));

    private static string PlanJson(int precision, int duration = 9000) => JsonSerializer.Serialize(new
    {
        itineraries = new[]
        {
            new
            {
                duration,
                legs = new[]
                {
                    new { legGeometry = new { points = Polyline6.Encode([Warsaw, new GeoPointDto(51.1, 20.0)], precision), precision, length = 2 } },
                    new { legGeometry = new { points = Polyline6.Encode([new GeoPointDto(51.1, 20.0), Krakow], precision), precision, length = 2 } }
                }
            }
        }
    });

    private static TransitousClient CreateClient(StubHttpMessageHandler handler) =>
        new(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(GeoTestSupport.Options()), new GeoRateLimiters(new FakeGeoClock()));

    private static (TransitousRouteProvider Provider, InMemoryTransitousQuotaStore Quota, StubHttpMessageHandler Handler) CreateProvider(string body, bool enabled = true, int budget = 600, int initialReservations = 0)
    {
        var handler = StubHttpMessageHandler.Json(body);
        var clock = new FakeGeoClock();
        var quota = new InMemoryTransitousQuotaStore(initialReservations);
        var options = GeoTestSupport.Wrap(GeoTestSupport.Options(o => { o.TransitousEnabled = enabled; o.TransitousDailyBudget = budget; }));
        return (new TransitousRouteProvider(CreateClient(handler), quota, options, clock), quota, handler);
    }

    [Fact]
    public async Task PlanAsync_WhenCalled_BuildsExactUrlAndUserAgent()
    {
        var handler = StubHttpMessageHandler.Json(PlanJson(6));

        await CreateClient(handler).PlanAsync(Warsaw, Krakow, DepartAt, CancellationToken.None);

        var request = Assert.Single(handler.Requests);
        Assert.Equal("https://api.transitous.org/api/v5/plan?fromPlace=52.2297,21.0122&toPlace=50.0647,19.945&time=2026-12-10T06%3A55%3A00Z", request.Uri.AbsoluteUri);
        Assert.Equal(GeoTestSupport.UserAgent, request.UserAgent);
    }

    [Theory]
    [InlineData(5)]
    [InlineData(6)]
    public async Task PlanAsync_WhenItineraryReturned_DecodesGeometryByResponsePrecision(int precision)
    {
        var plan = await CreateClient(StubHttpMessageHandler.Json(PlanJson(precision))).PlanAsync(Warsaw, Krakow, DepartAt, CancellationToken.None);

        Assert.NotNull(plan);
        Assert.Equal(3, plan.Points.Count);
        Assert.Equal(Warsaw.Lat, plan.Points[0].Lat, 4);
        Assert.Equal(Krakow.Lng, plan.Points[^1].Lng, 4);
        Assert.Equal(9000, plan.DurationSeconds);
        Assert.InRange(plan.DistanceMeters, 250_000, 350_000);
    }

    [Fact]
    public async Task PlanAsync_WhenNoItineraries_ReturnsNull()
    {
        var plan = await CreateClient(StubHttpMessageHandler.Json("""{"itineraries":[],"direct":[]}""")).PlanAsync(Warsaw, Krakow, DepartAt, CancellationToken.None);

        Assert.Null(plan);
    }

    [Fact]
    public async Task RouteAsync_WhenPlanSucceeds_ReturnsTransitousAndCountsBudget()
    {
        var (provider, quota, _) = CreateProvider(PlanJson(6));

        var response = await provider.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None);

        Assert.Equal(RouteSource.Transitous, response.RouteSource);
        Assert.False(response.IsApproximation);
        Assert.Null(response.Notice);
        Assert.Equal(9000, response.DurationSeconds);
        Assert.Equal(1, quota.Reservations);
    }

    [Fact]
    public async Task RouteAsync_WhenTwoInstancesRaceForLastQuotaSlot_OnlyOneCallsTransitous()
    {
        var quota = new InMemoryTransitousQuotaStore();
        var clock = new FakeGeoClock();
        var options = GeoTestSupport.Wrap(GeoTestSupport.Options(o =>
        {
            o.TransitousEnabled = true;
            o.TransitousDailyBudget = 1;
        }));
        var firstHandler = StubHttpMessageHandler.Json(PlanJson(6));
        var secondHandler = StubHttpMessageHandler.Json(PlanJson(6));
        var first = new TransitousRouteProvider(CreateClient(firstHandler), quota, options, clock);
        var second = new TransitousRouteProvider(CreateClient(secondHandler), quota, options, clock);

        await Task.WhenAll(
            first.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None),
            second.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None));

        Assert.Equal(1, firstHandler.Requests.Count + secondHandler.Requests.Count);
    }

    [Fact]
    public async Task RouteAsync_WhenBudgetExhausted_ReturnsStraightWithNoticeWithoutHttp()
    {
        var (provider, _, handler) = CreateProvider(PlanJson(6), budget: 600, initialReservations: 600);

        var response = await provider.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.True(response.IsApproximation);
        Assert.Equal("TransitousBudgetExhausted", response.Notice);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task RouteAsync_WhenDisabled_ReturnsStraightWithUnavailableNoticeWithoutHttp()
    {
        var (provider, _, handler) = CreateProvider(PlanJson(6), enabled: false);

        var response = await provider.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.Equal("TransitousUnavailable", response.Notice);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task RouteAsync_WhenProviderFails_ReturnsStraightWithUnavailableNotice()
    {
        var handler = StubHttpMessageHandler.Json("{}", System.Net.HttpStatusCode.InternalServerError);
        var provider = new TransitousRouteProvider(CreateClient(handler), new InMemoryTransitousQuotaStore(), GeoTestSupport.Wrap(GeoTestSupport.Options(o => o.TransitousEnabled = true)), new FakeGeoClock());

        var response = await provider.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None);

        Assert.Equal(RouteSource.Straight, response.RouteSource);
        Assert.Equal("TransitousUnavailable", response.Notice);
    }

    [Fact]
    public async Task RouteAsync_WhenNoItinerary_ReturnsStraightWithUnavailableNotice()
    {
        var (provider, _, _) = CreateProvider("""{"itineraries":[]}""");

        var response = await provider.RouteAsync([Warsaw, Krakow], DepartAt, CancellationToken.None);

        Assert.Equal("TransitousUnavailable", response.Notice);
    }

    [Fact]
    public async Task RouteAsync_WhenThreePoints_ChainsPairsAndCountsEachAgainstBudget()
    {
        var (provider, quota, handler) = CreateProvider(PlanJson(6));

        var response = await provider.RouteAsync([Warsaw, Krakow, Warsaw], DepartAt, CancellationToken.None);

        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal(18000, response.DurationSeconds);
        Assert.Equal(2, quota.Reservations);
    }

    [Fact]
    public async Task RouteAsync_WhenBudgetRunsOutMidChain_ReturnsStraightWithBudgetNotice()
    {
        var (provider, _, handler) = CreateProvider(PlanJson(6), budget: 1);

        var response = await provider.RouteAsync([Warsaw, Krakow, Warsaw], DepartAt, CancellationToken.None);

        Assert.Equal("TransitousBudgetExhausted", response.Notice);
        Assert.Single(handler.Requests);
    }

}
