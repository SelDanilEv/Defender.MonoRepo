using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class PhotonClientTests
{
    private const string AirportJson = """
        {"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":[42.4826,42.1767]},
        "properties":{"name":"Kutaisi International Airport","country":"Georgia","city":"Kutaisi","osm_key":"aeroway","osm_value":"aerodrome","type":"house"}}]}
        """;

    private static PhotonClient Create(StubHttpMessageHandler handler) => new(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(GeoTestSupport.Options()));

    [Fact]
    public async Task SearchAsync_WhenBiasProvided_BuildsExpectedUrlAndUserAgent()
    {
        var handler = StubHttpMessageHandler.Json(AirportJson);

        await Create(handler).SearchAsync(new GeoSearchRequest("Kutaisi airport", 52.2, 21.0, 5, "en"), CancellationToken.None);

        var request = Assert.Single(handler.Requests);
        Assert.Equal("https://photon.komoot.io/api/?q=Kutaisi%20airport&limit=5&lang=en&lat=52.2&lon=21", request.Uri.AbsoluteUri);
        Assert.Equal(GeoTestSupport.UserAgent, request.UserAgent);
    }

    [Fact]
    public async Task SearchAsync_WhenLanguageUnsupportedAndNoBias_OmitsLangAndBias()
    {
        var handler = StubHttpMessageHandler.Json(AirportJson);

        await Create(handler).SearchAsync(new GeoSearchRequest("x1", null, null, 3, "ka"), CancellationToken.None);

        Assert.Equal("https://photon.komoot.io/api/?q=x1&limit=3", handler.Requests[0].Uri.AbsoluteUri);
    }

    [Fact]
    public async Task SearchAsync_WhenFeatureReturned_MapsFieldsAndSuggestedKind()
    {
        var results = await Create(StubHttpMessageHandler.Json(AirportJson)).SearchAsync(new GeoSearchRequest("kut", null, null), CancellationToken.None);

        var result = Assert.Single(results);
        Assert.Equal("Kutaisi International Airport", result.Name);
        Assert.Equal(42.1767, result.Location.Lat);
        Assert.Equal(42.4826, result.Location.Lng);
        Assert.Equal("aeroway:aerodrome", result.Kind);
        Assert.Equal(StopKind.Airport, result.SuggestedKind);
        Assert.Equal("photon", result.Source);
        Assert.Null(result.TimeZoneId);
        Assert.Equal("Kutaisi International Airport, Kutaisi, Georgia", result.Label);
    }

    [Fact]
    public async Task ReverseAsync_WhenCalled_BuildsExpectedUrl()
    {
        var handler = StubHttpMessageHandler.Json(AirportJson);

        var result = await Create(handler).ReverseAsync(42.1767, 42.4826, "en", CancellationToken.None);

        Assert.NotNull(result);
        Assert.Equal("https://photon.komoot.io/reverse?lat=42.1767&lon=42.4826&lang=en", handler.Requests[0].Uri.AbsoluteUri);
    }

    [Fact]
    public async Task ReverseAsync_WhenNoFeatures_ReturnsNull()
    {
        var result = await Create(StubHttpMessageHandler.Json("""{"type":"FeatureCollection","features":[]}""")).ReverseAsync(0, 0, "en", CancellationToken.None);

        Assert.Null(result);
    }

    [Fact]
    public async Task SearchAsync_WhenServerFails_ThrowsGeoProviderException()
    {
        var handler = StubHttpMessageHandler.Json("{}", System.Net.HttpStatusCode.ServiceUnavailable);

        var exception = await Assert.ThrowsAsync<GeoProviderException>(() => Create(handler).SearchAsync(new GeoSearchRequest("kut", null, null), CancellationToken.None));

        Assert.Equal("TRAVEL_GEO_UPSTREAM_FAILED", exception.Code);
    }
}
