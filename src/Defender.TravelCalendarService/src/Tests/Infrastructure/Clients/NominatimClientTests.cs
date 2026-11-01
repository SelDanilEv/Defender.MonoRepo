using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class NominatimClientTests
{
    private const string ItemJson = """
        {"lat":"41.6938","lon":"44.8015","category":"tourism","type":"hotel","name":"Hotel Tbilisi","display_name":"Hotel Tbilisi, Tbilisi, Georgia",
        "address":{"road":"Rustaveli Avenue","house_number":"12","city":"Tbilisi","country":"Georgia"}}
        """;

    private static readonly string SearchJson = $"[{ItemJson}]";

    private static NominatimClient Create(StubHttpMessageHandler handler, FakeGeoClock? clock = null) =>
        new(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(GeoTestSupport.Options()), new GeoRateLimiters(clock ?? new FakeGeoClock()));

    [Fact]
    public async Task SearchAsync_WhenCalled_BuildsExpectedUrlAndUserAgent()
    {
        var handler = StubHttpMessageHandler.Json(SearchJson);

        await Create(handler).SearchAsync(new GeoSearchRequest("Tbilisi hotel", null, null, 4, "en"), CancellationToken.None);

        var request = Assert.Single(handler.Requests);
        Assert.Equal("https://nominatim.openstreetmap.org/search?q=Tbilisi%20hotel&format=jsonv2&addressdetails=1&limit=4&accept-language=en", request.Uri.AbsoluteUri);
        Assert.Equal(GeoTestSupport.UserAgent, request.UserAgent);
    }

    [Fact]
    public async Task SearchAsync_WhenResultReturned_MapsFields()
    {
        var results = await Create(StubHttpMessageHandler.Json(SearchJson)).SearchAsync(new GeoSearchRequest("tbilisi", null, null), CancellationToken.None);

        var result = Assert.Single(results);
        Assert.Equal("Hotel Tbilisi", result.Name);
        Assert.Equal(41.6938, result.Location.Lat);
        Assert.Equal(44.8015, result.Location.Lng);
        Assert.Equal("Rustaveli Avenue", result.Street);
        Assert.Equal("12", result.HouseNumber);
        Assert.Equal("Tbilisi", result.City);
        Assert.Equal("tourism:hotel", result.Kind);
        Assert.Equal(StopKind.Hotel, result.SuggestedKind);
        Assert.Equal("nominatim", result.Source);
    }

    [Fact]
    public async Task ReverseAsync_WhenCalled_BuildsExpectedUrl()
    {
        var handler = StubHttpMessageHandler.Json(ItemJson);

        var result = await Create(handler).ReverseAsync(41.6938, 44.8015, "en", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal("https://nominatim.openstreetmap.org/reverse?lat=41.6938&lon=44.8015&format=jsonv2&addressdetails=1&accept-language=en", handler.Requests[0].Uri.AbsoluteUri);
    }

    [Fact]
    public async Task ReverseAsync_WhenNothingFound_ReturnsNull()
    {
        var result = await Create(StubHttpMessageHandler.Json("""{"error":"Unable to geocode"}""")).ReverseAsync(0, 0, "en", CancellationToken.None);

        Assert.Null(result);
    }

    [Fact]
    public async Task SearchAsync_WhenCalledTwice_WaitsOneSecondBetweenRequests()
    {
        var clock = new FakeGeoClock();
        var client = Create(StubHttpMessageHandler.Json(SearchJson), clock);

        await client.SearchAsync(new GeoSearchRequest("one", null, null), CancellationToken.None);
        await client.SearchAsync(new GeoSearchRequest("two", null, null), CancellationToken.None);

        Assert.Equal([TimeSpan.FromSeconds(1)], clock.Delays);
    }
}
