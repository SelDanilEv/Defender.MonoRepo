using System.Net;
using System.Text.Json;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Defender.TravelCalendarService.WebApi;
using Defender.TravelCalendarService.WebApi.Controllers.V1;
using Hellang.Middleware.ProblemDetails;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Moq;

namespace Defender.TravelCalendarService.Tests.Controllers;

public sealed class TravelGeoProblemDetailsIntegrationTests
{
    [Fact]
    public async Task Search_WhenGeoIdentityConfigurationIsInvalid_Returns503WithoutExternalRequest()
    {
        var handler = new RecordingHttpMessageHandler();
        using var httpClient = new HttpClient(handler);
        var options = Options.Create(new GeoOptions());
        var limiters = new GeoRateLimiters(new SystemGeoClock());
        var search = new GeoSearchService(
            new PhotonClient(httpClient, options),
            new NominatimClient(httpClient, options, limiters));
        using var host = await CreateHost(search);
        using var client = host.GetTestClient();

        using var response = await client.GetAsync("/api/V1/travel-calendar/geo/search?q=Warsaw");
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal((int)HttpStatusCode.ServiceUnavailable, document.RootElement.GetProperty("status").GetInt32());
        Assert.Equal("TRAVEL_GEO_CONFIGURATION_INVALID", document.RootElement.GetProperty("code").GetString());
        Assert.Empty(handler.Requests);
    }

    private static Task<IHost> CreateHost(IGeoSearchService search)
    {
        return new HostBuilder()
            .UseEnvironment("Local")
            .ConfigureWebHost(webHost => webHost
                .UseTestServer()
                .ConfigureAppConfiguration((_, configuration) => configuration.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["JwtLocalDevelopmentKey"] = "travel-calendar-test-signing-key",
                    ["JwtTokenIssuer"] = "travel-calendar-test-issuer",
                    ["JwtTokenAudience"] = "travel-calendar-test-audience",
                }))
                .ConfigureServices((context, services) =>
                {
                    services.AddTravelCalendarWebApi(context.Configuration, context.HostingEnvironment);
                    services.AddControllers().AddApplicationPart(typeof(TravelGeoController).Assembly);
                    services.AddSingleton(search);
                    services.AddSingleton(Mock.Of<IGeoRouteService>());
                })
                .Configure(app =>
                {
                    app.UseRouting();
                    app.UseAuthentication();
                    app.UseAuthorization();
                    app.UseProblemDetails();
                    app.UseEndpoints(endpoints => endpoints.MapControllers().AllowAnonymous());
                }))
            .StartAsync();
    }

    private sealed class RecordingHttpMessageHandler : HttpMessageHandler
    {
        public List<Uri> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"features\":[]}"),
            });
        }
    }
}
