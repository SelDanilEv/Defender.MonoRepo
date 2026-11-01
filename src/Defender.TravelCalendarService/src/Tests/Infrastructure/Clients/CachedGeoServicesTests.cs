using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Moq;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public class CachedGeoServicesTests
{
    private static readonly GeoPointDto Start = new(52.2297, 21.0122);
    private static readonly GeoPointDto End = new(52.1657, 20.9671);

    private static GeoSearchResultDto Result(string name) => new(name, name, Start, null, null, null, null, null, StopKind.Other, null, "photon");

    [Fact]
    public async Task SearchAsync_WhenCalledTwice_CallsInnerOnceAndUsesContractKeyAndTtl()
    {
        var inner = new Mock<IGeoSearchService>();
        inner.Setup(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync([Result("a"), Result("b")]);
        var cache = new InMemoryDistributedCache();
        var service = new CachedGeoSearchService(inner.Object, cache);
        var request = new GeoSearchRequest("  Kutaisi   Airport ", 42.17, 42.48, 1, "en");

        var first = await service.SearchAsync(request, CancellationToken.None);
        var second = await service.SearchAsync(request, CancellationToken.None);

        Assert.Single(first);
        Assert.Single(second);
        inner.Verify(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()), Times.Once);
        Assert.Equal(("geo:search:en:false:kutaisi airport:42.2,42.5", TimeSpan.FromDays(30)), cache.Writes.Single());
    }

    [Fact]
    public async Task SearchAsync_WhenInnerReturnsEmpty_CachesEmptyResult()
    {
        var inner = new Mock<IGeoSearchService>();
        inner.Setup(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>())).ReturnsAsync([]);
        var service = new CachedGeoSearchService(inner.Object, new InMemoryDistributedCache());

        await service.SearchAsync(new GeoSearchRequest("nothing here", null, null), CancellationToken.None);
        var second = await service.SearchAsync(new GeoSearchRequest("nothing here", null, null), CancellationToken.None);

        Assert.Empty(second);
        inner.Verify(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SearchAsync_WhenAutocompleteChanges_UsesSeparateCacheEntries()
    {
        var inner = new Mock<IGeoSearchService>();
        inner.SetupSequence(s => s.SearchAsync(It.IsAny<GeoSearchRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([Result("normal")])
            .ReturnsAsync([Result("autocomplete")]);
        var cache = new InMemoryDistributedCache();
        var service = new CachedGeoSearchService(inner.Object, cache);

        var normal = await service.SearchAsync(new GeoSearchRequest("Warsaw", null, null), CancellationToken.None);
        var autocomplete = await service.SearchAsync(new GeoSearchRequest("Warsaw", null, null, Autocomplete: true), CancellationToken.None);

        Assert.Equal("normal", Assert.Single(normal).Name);
        Assert.Equal("autocomplete", Assert.Single(autocomplete).Name);
        Assert.Equal(2, inner.Invocations.Count(invocation => invocation.Method.Name == nameof(IGeoSearchService.SearchAsync)));
        Assert.Equal(2, cache.Writes.Count);
        Assert.NotEqual(cache.Writes[0].Key, cache.Writes[1].Key);
    }

    [Fact]
    public async Task ReverseAsync_WhenCalledTwice_CallsInnerOnceWithContractKey()
    {
        var inner = new Mock<IGeoSearchService>();
        inner.Setup(s => s.ReverseAsync(It.IsAny<double>(), It.IsAny<double>(), It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(Result("x"));
        var cache = new InMemoryDistributedCache();
        var service = new CachedGeoSearchService(inner.Object, cache);

        await service.ReverseAsync(52.229712, 21.012234, "en", CancellationToken.None);
        var second = await service.ReverseAsync(52.229712, 21.012234, "en", CancellationToken.None);

        Assert.Equal("x", second?.Name);
        inner.Verify(s => s.ReverseAsync(It.IsAny<double>(), It.IsAny<double>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
        Assert.Equal(("geo:reverse:52.22971:21.01223", TimeSpan.FromDays(30)), cache.Writes.Single());
    }

    [Fact]
    public async Task ReverseAsync_WhenNothingFound_CachesNegativeResult()
    {
        var inner = new Mock<IGeoSearchService>();
        inner.Setup(s => s.ReverseAsync(It.IsAny<double>(), It.IsAny<double>(), It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync((GeoSearchResultDto?)null);
        var service = new CachedGeoSearchService(inner.Object, new InMemoryDistributedCache());

        await service.ReverseAsync(1, 2, "en", CancellationToken.None);
        var second = await service.ReverseAsync(1, 2, "en", CancellationToken.None);

        Assert.Null(second);
        inner.Verify(s => s.ReverseAsync(It.IsAny<double>(), It.IsAny<double>(), It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task PreviewAsync_WhenRoadRouteRepeated_SecondCallSkipsHttp()
    {
        var body = JsonSerializer.Serialize(new { code = "Ok", routes = new[] { new { distance = 1000.0, duration = 60.0, geometry = Polyline6.Encode([Start, End]) } } });
        var handler = StubHttpMessageHandler.Json(body);
        var cache = new InMemoryDistributedCache();
        var osrm = new FossgisOsrmClient(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(GeoTestSupport.Options()), new GeoRateLimiters(new FakeGeoClock()));
        var transitous = new TransitousRouteProvider(Mock.Of<ITransitousClient>(), new InMemoryTransitousQuotaStore(), GeoTestSupport.Wrap(GeoTestSupport.Options()), new FakeGeoClock());
        var service = new CachedGeoRouteService(new GeoRouteService(osrm, transitous), cache);
        var request = new RoutePreviewRequest(TransportMode.Taxi, [Start, End], null);

        var first = await service.PreviewAsync(request, CancellationToken.None);
        var second = await service.PreviewAsync(request, CancellationToken.None);

        Assert.Equal(RouteSource.FossgisOsrm, first.RouteSource);
        Assert.Equal(first, second);
        Assert.Single(handler.Requests);
        Assert.Equal(TimeSpan.FromDays(7), cache.Writes.Single().Ttl);
        Assert.StartsWith("geo:route:car:", cache.Writes.Single().Key);
    }

    [Fact]
    public async Task PreviewAsync_WhenTransitousFallsBack_DoesNotCacheResult()
    {
        var cache = new InMemoryDistributedCache();
        var transitous = new TransitousRouteProvider(Mock.Of<ITransitousClient>(), new InMemoryTransitousQuotaStore(), GeoTestSupport.Wrap(GeoTestSupport.Options()), new FakeGeoClock());
        var service = new CachedGeoRouteService(new GeoRouteService(Mock.Of<IFossgisOsrmClient>(), transitous), cache);

        var response = await service.PreviewAsync(new RoutePreviewRequest(TransportMode.Train, [Start, End], null), CancellationToken.None);

        Assert.Equal("TransitousUnavailable", response.Notice);
        Assert.Empty(cache.Writes);
    }

    [Fact]
    public async Task PreviewAsync_WhenTransitousSucceeds_CachesUnderTransitousKeyForOneDay()
    {
        var cache = new InMemoryDistributedCache();
        var client = new Mock<ITransitousClient>();
        client.Setup(c => c.PlanAsync(It.IsAny<GeoPointDto>(), It.IsAny<GeoPointDto>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>())).ReturnsAsync(new RoutedPath(5000, 600, [Start, End]));
        var transitous = new TransitousRouteProvider(client.Object, new InMemoryTransitousQuotaStore(), GeoTestSupport.Wrap(GeoTestSupport.Options(o => o.TransitousEnabled = true)), new FakeGeoClock());
        var service = new CachedGeoRouteService(new GeoRouteService(Mock.Of<IFossgisOsrmClient>(), transitous), cache);
        var request = new RoutePreviewRequest(TransportMode.Metro, [Start, End], null);

        await service.PreviewAsync(request, CancellationToken.None);
        await service.PreviewAsync(request, CancellationToken.None);

        client.Verify(c => c.PlanAsync(It.IsAny<GeoPointDto>(), It.IsAny<GeoPointDto>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()), Times.Once);
        Assert.Contains(cache.Writes, write => write.Key.StartsWith("geo:route:transitous:", StringComparison.Ordinal) && write.Ttl == TimeSpan.FromDays(1));
    }
}
