using System.Net;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Infrastructure.Geo;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class GeoSearchServiceTests
{
    private const string PhotonJson = """{"features":[{"geometry":{"coordinates":[21.0,52.2]},"properties":{"name":"Photon Place"}}]}""";
    private const string NominatimJson = """[{"lat":"52.2","lon":"21.0","name":"Nominatim Place","category":"place","type":"city"}]""";
    private const string NominatimReverseJson = """{"lat":"52.2","lon":"21.0","name":"Nominatim Place","category":"place","type":"city"}""";

    private static (GeoSearchService Service, StubHttpMessageHandler Handler) Create(HttpStatusCode photonStatus, string photonBody)
    {
        var handler = new StubHttpMessageHandler(request => request.Uri.Host.Contains("photon", StringComparison.Ordinal)
            ? StubHttpMessageHandler.JsonResponse(photonBody, photonStatus)
            : StubHttpMessageHandler.JsonResponse(request.Uri.AbsolutePath.EndsWith("reverse", StringComparison.Ordinal) ? NominatimReverseJson : NominatimJson));
        var options = GeoTestSupport.Wrap(GeoTestSupport.Options());
        var photon = new PhotonClient(GeoTestSupport.Client(handler), options);
        var nominatim = new NominatimClient(GeoTestSupport.Client(handler), options, new GeoRateLimiters(new FakeGeoClock()));
        return (new GeoSearchService(photon, nominatim), handler);
    }

    [Fact]
    public async Task SearchAsync_WhenPhotonSucceeds_DoesNotCallNominatim()
    {
        var (service, handler) = Create(HttpStatusCode.OK, PhotonJson);

        var results = await service.SearchAsync(new GeoSearchRequest("warsaw", null, null), CancellationToken.None);

        Assert.Equal("photon", Assert.Single(results).Source);
        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task SearchAsync_WhenPhotonFailsAndNotAutocomplete_FallsBackToNominatim()
    {
        var (service, handler) = Create(HttpStatusCode.BadGateway, "{}");

        var results = await service.SearchAsync(new GeoSearchRequest("warsaw", null, null), CancellationToken.None);

        Assert.Equal("nominatim", Assert.Single(results).Source);
        Assert.Equal(2, handler.Requests.Count);
    }

    [Fact]
    public async Task SearchAsync_WhenPhotonReturnsEmptyAndNotAutocomplete_FallsBackToNominatim()
    {
        var (service, _) = Create(HttpStatusCode.OK, """{"features":[]}""");

        var results = await service.SearchAsync(new GeoSearchRequest("warsaw", null, null), CancellationToken.None);

        Assert.Equal("nominatim", Assert.Single(results).Source);
    }

    [Fact]
    public async Task SearchAsync_WhenPhotonReturnsEmptyAndAutocomplete_DoesNotCallNominatim()
    {
        var (service, handler) = Create(HttpStatusCode.OK, """{"features":[]}""");

        var results = await service.SearchAsync(new GeoSearchRequest("war", null, null, Autocomplete: true), CancellationToken.None);

        Assert.Empty(results);
        Assert.Single(handler.Requests);
        Assert.Contains("photon", handler.Requests[0].Uri.Host, StringComparison.Ordinal);
    }

    [Fact]
    public async Task SearchAsync_WhenPhotonFailsAndAutocomplete_ThrowsWithoutNominatim()
    {
        var (service, handler) = Create(HttpStatusCode.BadGateway, "{}");

        await Assert.ThrowsAsync<GeoProviderException>(() => service.SearchAsync(new GeoSearchRequest("war", null, null, Autocomplete: true), CancellationToken.None));

        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task SearchAsync_WhenIdentityConfigurationIsInvalid_PropagatesActionableFailureWithoutFallback()
    {
        var handler = new StubHttpMessageHandler(_ => StubHttpMessageHandler.JsonResponse(PhotonJson));
        var options = GeoTestSupport.Wrap(GeoTestSupport.Options(configure => configure.UserAgentContact = string.Empty));
        var photon = new PhotonClient(GeoTestSupport.Client(handler), options);
        var nominatim = new NominatimClient(GeoTestSupport.Client(handler), options, new GeoRateLimiters(new FakeGeoClock()));
        var service = new GeoSearchService(photon, nominatim);

        var exception = await Assert.ThrowsAsync<GeoConfigurationException>(() => service.SearchAsync(new GeoSearchRequest("Warsaw", null, null), CancellationToken.None));

        Assert.Contains("GeoOptions.UserAgentContact", exception.Message, StringComparison.Ordinal);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task ReverseAsync_WhenPhotonFails_FallsBackToNominatim()
    {
        var (service, _) = Create(HttpStatusCode.BadGateway, "{}");

        var result = await service.ReverseAsync(52.2, 21.0, "en", CancellationToken.None);

        Assert.Equal("nominatim", result?.Source);
    }
}
