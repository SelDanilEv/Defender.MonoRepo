using Defender.Portal.Application.Common.Interfaces.Wrappers;
using Defender.Portal.Application.DTOs.TravelCalendar;
using Defender.Portal.WebUI.Controllers.V1;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Defender.Portal.Tests.Controllers;

public sealed class TravelItineraryModelBindingTests
{
    [Theory]
    [InlineData("GET", "/api/travelcalendar/geo/search?q=Warsaw&autocomplete=bad", null)]
    [InlineData("GET", "/api/travelcalendar/geo/reverse?lat=bad&lng=21", null)]
    [InlineData("GET", "/api/travelcalendar/geo/reverse?lat=52.2&lng=bad", null)]
    [InlineData("DELETE", "/api/travelcalendar/events/11111111-1111-1111-1111-111111111111/itinerary/stops/22222222-2222-2222-2222-222222222222?cascade=bad", "{\"expectedVersion\":12}")]
    public async Task TravelAction_WhenQueryBindingIsInvalid_ReturnsBadRequestWithoutCallingWrapper(string method, string path, string? body)
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Loose);
        using var host = await CreateHost(wrapper.Object);
        using var client = host.GetTestClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (body is not null)
        {
            request.Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json");
        }

        using var response = await client.SendAsync(request);

        Assert.Equal(StatusCodes.Status400BadRequest, (int)response.StatusCode);
        wrapper.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task PreviewRoute_WhenJsonBodyIsMalformed_ReturnsBadRequestWithoutCallingWrapper()
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Loose);
        using var host = await CreateHost(wrapper.Object);
        using var client = host.GetTestClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/travelcalendar/geo/route")
        {
            Content = new StringContent("{\"mode\":", System.Text.Encoding.UTF8, "application/json"),
        };

        using var response = await client.SendAsync(request);

        Assert.Equal(StatusCodes.Status400BadRequest, (int)response.StatusCode);
        wrapper.VerifyNoOtherCalls();
    }

    public static IEnumerable<object[]> InvalidReplaceItineraryBodies()
    {
        yield return ["missing expectedVersion", """
            {"defaultTimeZoneId":"Europe/Warsaw","stops":[],"legs":[],"places":[]}
            """];
        yield return ["numeric stop kind", """
            {"expectedVersion":12,"defaultTimeZoneId":"Europe/Warsaw","stops":[{"name":"Warsaw","kind":4,"location":{"lat":52.2297,"lng":21.0122}}],"legs":[],"places":[]}
            """];
        yield return ["non-ISO arrival", """
            {"expectedVersion":12,"defaultTimeZoneId":"Europe/Warsaw","stops":[{"name":"Warsaw","kind":"City","location":{"lat":52.2297,"lng":21.0122},"arriveAt":"11/01/2026 07:55 +01:00"}],"legs":[],"places":[]}
            """];
    }

    [Theory]
    [MemberData(nameof(InvalidReplaceItineraryBodies))]
    public async Task ReplaceItinerary_WhenStrictJsonContractIsInvalid_ReturnsBadRequestWithoutCallingWrapper(string _, string body)
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Loose);
        using var host = await CreateHost(wrapper.Object);
        using var client = host.GetTestClient();
        using var request = new HttpRequestMessage(HttpMethod.Put, "/api/travelcalendar/events/11111111-1111-1111-1111-111111111111/itinerary")
        {
            Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
        };

        using var response = await client.SendAsync(request);

        Assert.Equal(StatusCodes.Status400BadRequest, (int)response.StatusCode);
        wrapper.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("&autocomplete=true", "/geo/search?q=Warsaw&autocomplete=true")]
    [InlineData("&autocomplete=false", "/geo/search?q=Warsaw&autocomplete=false")]
    [InlineData("", "/geo/search?q=Warsaw")]
    public async Task SearchGeo_WhenAutocompleteIsValid_MapsQueryBeforeCallingWrapper(string query, string expectedPath)
    {
        var wrapper = new Mock<ITravelItineraryWrapper>(MockBehavior.Strict);
        wrapper
            .Setup(item => item.SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, expectedPath, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<GeoSearchResultDto>());
        using var host = await CreateHost(wrapper.Object);
        using var client = host.GetTestClient();

        using var response = await client.GetAsync($"/api/travelcalendar/geo/search?q=Warsaw{query}");

        Assert.Equal(StatusCodes.Status200OK, (int)response.StatusCode);
        wrapper.Verify(item => item.SendAsync<IReadOnlyList<GeoSearchResultDto>>(HttpMethod.Get, expectedPath, null, It.IsAny<CancellationToken>()), Times.Once);
        wrapper.VerifyNoOtherCalls();
    }

    private static Task<IHost> CreateHost(ITravelItineraryWrapper wrapper)
    {
        return new HostBuilder()
            .ConfigureWebHost(webHost => webHost
                .UseTestServer()
                .ConfigureServices(services =>
                {
                    services.AddControllers().AddApplicationPart(typeof(TravelItineraryController).Assembly);
                    services.Configure<ApiBehaviorOptions>(options => options.SuppressModelStateInvalidFilter = true);
                    services.AddAuthorization();
                    services.AddSingleton(wrapper);
                })
                .Configure(app =>
                {
                    app.UseRouting();
                    app.UseAuthorization();
                    app.UseEndpoints(endpoints => endpoints.MapControllers().AllowAnonymous());
                }))
            .StartAsync();
    }
}
