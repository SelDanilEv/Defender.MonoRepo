using System.Net;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Defender.TravelCalendarService.Infrastructure;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Moq;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public sealed class GeoHttpTests
{
    [Theory]
    [InlineData("", "contact", "UserAgentContact")]
    [InlineData("ops@example.com", "contact", "UserAgentContact")]
    [InlineData("ops@example.invalid", "contact", "UserAgentContact")]
    [InlineData("not-an-email", "contact", "UserAgentContact")]
    [InlineData("ops@openstreetmap", "contact", "UserAgentContact")]
    [InlineData("ops@_openstreetmap.org", "contact", "UserAgentContact")]
    [InlineData("https://example.org/contact", "contact", "UserAgentContact")]
    [InlineData("http://www.openstreetmap.org/contact", "contact", "UserAgentContact")]
    [InlineData("https://openstreetmap.org:bad/contact", "contact", "UserAgentContact")]
    [InlineData("https://_openstreetmap.org/contact", "contact", "UserAgentContact")]
    [InlineData("https://user:secret@openstreetmap.org/contact", "contact", "UserAgentContact")]
    [InlineData("https://www.openstreetmap.org/contact\r\nX-Injected: yes", "contact", "UserAgentContact")]
    [InlineData("", "product", "UserAgentProduct")]
    [InlineData("Defender.TravelCalendarService", "product", "UserAgentProduct")]
    [InlineData("Defender TravelCalendarService/1.0", "product", "UserAgentProduct")]
    [InlineData("Defender.TravelCalendarService/1.0\r\nAuthorization: secret", "product", "UserAgentProduct")]
    public async Task SearchAsync_WhenUserAgentConfigurationIsInvalid_RejectsBeforeSending(string value, string field, string expectedOption)
    {
        var handler = new StubHttpMessageHandler(_ => StubHttpMessageHandler.JsonResponse("{\"features\":[]}", HttpStatusCode.OK));
        var options = GeoTestSupport.Options(configure =>
        {
            if (field == "contact") configure.UserAgentContact = value;
            else configure.UserAgentProduct = value;
        });
        var client = new PhotonClient(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(options));

        var exception = await Assert.ThrowsAsync<GeoConfigurationException>(() => client.SearchAsync(new GeoSearchRequest("Warsaw", null, null), CancellationToken.None));

        Assert.Equal("TRAVEL_GEO_CONFIGURATION_INVALID", exception.Code);
        Assert.Contains($"GeoOptions.{expectedOption}", exception.Message, StringComparison.Ordinal);
        Assert.Empty(handler.Requests);
    }

    [Theory]
    [InlineData("https://www.openstreetmap.org/contact")]
    public async Task SearchAsync_WhenUserAgentConfigurationIsValid_SendsConfiguredHeader(string contact)
    {
        var handler = new StubHttpMessageHandler(_ => StubHttpMessageHandler.JsonResponse("{\"features\":[]}", HttpStatusCode.OK));
        var options = GeoTestSupport.Options(configure => configure.UserAgentContact = contact);
        var client = new PhotonClient(GeoTestSupport.Client(handler), GeoTestSupport.Wrap(options));

        await client.SearchAsync(new GeoSearchRequest("Warsaw", null, null), CancellationToken.None);

        var request = Assert.Single(handler.Requests);
        Assert.Equal($"Defender.TravelCalendarService/1.0 (+contact: {contact})", request.UserAgent);
    }

    [Fact]
    public async Task GeoHttpClient_WhenRequestContainsCoordinates_DoesNotLogSensitiveUri()
    {
        var logs = new CapturingLoggerProvider();
        var handler = new StubHttpMessageHandler(_ => StubHttpMessageHandler.JsonResponse("{\"code\":\"NoRoute\",\"routes\":[]}", HttpStatusCode.OK));
        var services = new ServiceCollection();
        services.AddLogging(builder => builder.SetMinimumLevel(LogLevel.Trace).AddProvider(logs));
        services.Configure<GeoOptions>(options =>
        {
            options.UserAgentContact = "https://www.openstreetmap.org/contact";
            options.UserAgentProduct = "Defender.TravelCalendarService/1.0";
            options.OsrmBaseUrl = "https://routing.openstreetmap.de";
        });
        services.ConfigureHttpClientDefaults(builder => builder.ConfigurePrimaryHttpMessageHandler(() => handler));
        services.AddSingleton<IGeoClock, FakeGeoClock>();
        services.AddSingleton<GeoRateLimiters>();
        services.AddGeoHttpClients();
        using var provider = services.BuildServiceProvider();
        var client = provider.GetRequiredService<IFossgisOsrmClient>();

        await Assert.ThrowsAsync<GeoProviderException>(() => client.RouteAsync(RoutedProfile.Car, [new GeoPointDto(52.2297, 21.0122), new GeoPointDto(52.1657, 20.9671)], CancellationToken.None));

        Assert.Contains(handler.Requests, request => request.Uri.AbsolutePath.Contains("21.0122,52.2297", StringComparison.Ordinal));
        Assert.Empty(logs.Messages);
    }

    [Fact]
    public async Task TransitousRoute_WhenIdentityConfigurationIsInvalid_FailsActionablyWithoutSending()
    {
        var handler = new StubHttpMessageHandler(_ => StubHttpMessageHandler.JsonResponse("{}", HttpStatusCode.OK));
        var options = GeoTestSupport.Wrap(new GeoOptions { TransitousEnabled = true });
        var client = new TransitousClient(GeoTestSupport.Client(handler), options, new GeoRateLimiters(new FakeGeoClock()));
        var service = new TransitousRouteProvider(client, new InMemoryTransitousQuotaStore(), options, new FakeGeoClock());

        var exception = await Assert.ThrowsAsync<GeoConfigurationException>(() => service.RouteAsync(
            [new GeoPointDto(52.2297, 21.0122), new GeoPointDto(52.1657, 20.9671)], null, CancellationToken.None));

        Assert.Contains("GeoOptions.UserAgentProduct", exception.Message, StringComparison.Ordinal);
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task GreatCircleRoute_WhenIdentityConfigurationIsMissing_RemainsLocal()
    {
        var options = GeoTestSupport.Wrap(new GeoOptions { TransitousEnabled = true });
        var transitous = new TransitousRouteProvider(Mock.Of<ITransitousClient>(), new InMemoryTransitousQuotaStore(), options, new FakeGeoClock());
        var service = new GeoRouteService(Mock.Of<IFossgisOsrmClient>(), transitous);

        var result = await service.PreviewAsync(new RoutePreviewRequest(TransportMode.Flight, [new GeoPointDto(52.2297, 21.0122), new GeoPointDto(41.7, 44.8)], null), CancellationToken.None);

        Assert.Equal(RouteSource.GreatCircle, result.RouteSource);
        Assert.True(result.IsApproximation);
    }

    private sealed class CapturingLoggerProvider : ILoggerProvider
    {
        public List<string> Messages { get; } = [];

        public ILogger CreateLogger(string categoryName) => new CapturingLogger(categoryName, Messages);

        public void Dispose()
        {
        }
    }

    private sealed class CapturingLogger(string categoryName, List<string> messages) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            => messages.Add($"{categoryName}: {formatter(state, exception)}");
    }
}
