using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Defender.Common.Interfaces;
using Defender.Common.Wrapper.Internal;
using Defender.Portal.Application.Configuration.Options;
using Defender.Portal.Application.DTOs.TravelCalendar;
using Defender.Portal.Application.Models.ApiRequests.TravelCalendar;
using Defender.Portal.Infrastructure.Clients.TravelCalendar;
using Microsoft.Extensions.Options;

namespace Defender.Portal.Tests.Infrastructure.Clients;

public sealed class TravelItineraryClientTests
{
    [Fact]
    public async Task SendAsync_WhenReplacingItinerary_SendsUserJwtAndCamelCaseStringEnumBody()
    {
        var handler = new RecordingHandler(ItineraryResponse());
        var authentication = CreateAuthentication();
        var client = CreateClient(handler, authentication.Object);
        var request = new ReplaceItineraryRequest(
            7,
            "Europe/Warsaw",
            [new ItineraryStopInput(null, 0, "Airport", StopKind.Airport, new GeoPointDto(52.1, 21.0), null, "Europe/Warsaw", null, null, null, null)],
            [],
            []);

        var response = await client.SendAsync<TravelItineraryDto>(HttpMethod.Put, "/events/11111111-1111-4111-8111-111111111111/itinerary", request);

        Assert.Equal(HttpMethod.Put, handler.Method);
        Assert.Equal("/api/V1/travel-calendar/events/11111111-1111-4111-8111-111111111111/itinerary", handler.RequestUri!.AbsolutePath);
        Assert.Equal(new AuthenticationHeaderValue("Bearer", "user-token"), handler.Authorization);
        authentication.Verify(item => item.GetAuthenticationHeader(AuthorizationType.User), Times.Once);
        using var body = JsonDocument.Parse(handler.RequestBody!);
        Assert.Equal(7, body.RootElement.GetProperty("expectedVersion").GetInt64());
        Assert.Equal("Europe/Warsaw", body.RootElement.GetProperty("defaultTimeZoneId").GetString());
        Assert.Equal("Airport", body.RootElement.GetProperty("stops")[0].GetProperty("kind").GetString());
        Assert.False(body.RootElement.TryGetProperty("ExpectedVersion", out _));
        Assert.Equal(StopKind.Airport, Assert.Single(response.Stops).Kind);
    }

    [Fact]
    public async Task SendAsync_WhenGettingItinerary_SendsNoRequestBody()
    {
        var handler = new RecordingHandler(ItineraryResponse());
        var client = CreateClient(handler, CreateAuthentication().Object);

        await client.SendAsync<TravelItineraryDto>(HttpMethod.Get, "/events/11111111-1111-4111-8111-111111111111/itinerary", null);

        Assert.Null(handler.RequestBody);
        Assert.Equal(HttpMethod.Get, handler.Method);
    }

    [Fact]
    public async Task SendAsync_WhenPathContainsEncodedGeoQuery_PreservesQueryEncoding()
    {
        var handler = new RecordingHandler(ItineraryResponse());
        var client = CreateClient(handler, CreateAuthentication().Object);

        await client.SendAsync<TravelItineraryDto>(HttpMethod.Get, "/geo/search?q=Warsaw%20%26%20Tbilisi&limit=3&lang=pl", null);

        Assert.Equal("/api/V1/travel-calendar/geo/search?q=Warsaw%20%26%20Tbilisi&limit=3&lang=pl", handler.RequestUri!.PathAndQuery);
    }

    [Theory]
    [InlineData(HttpStatusCode.Conflict, "TRAVEL_ITINERARY_VERSION_CONFLICT")]
    [InlineData(HttpStatusCode.UnprocessableEntity, "TRAVEL_ITINERARY_INVALID")]
    [InlineData(HttpStatusCode.BadGateway, "TRAVEL_GEO_PROVIDER_FAILURE")]
    public async Task SendAsync_WhenUpstreamReturnsProblemDetails_PreservesStatusAndCode(HttpStatusCode status, string code)
    {
        var response = new HttpResponseMessage(status)
        {
            Content = new StringContent($"{{\"detail\":\"upstream detail\",\"code\":\"{code}\"{(status == HttpStatusCode.Conflict ? ",\"currentVersion\":12" : string.Empty)}}}", Encoding.UTF8, "application/problem+json"),
        };
        var client = CreateClient(new RecordingHandler(response), CreateAuthentication().Object);

        var exception = await Assert.ThrowsAsync<TravelCalendarUpstreamException>(
            () => client.SendAsync<TravelItineraryDto>(HttpMethod.Get, "/events/11111111-1111-4111-8111-111111111111/itinerary", null));

        Assert.Equal((int)status, exception.Status);
        Assert.Equal(code, exception.Code);
        Assert.Equal("upstream detail", exception.Message);
        if (status == HttpStatusCode.Conflict)
        {
            Assert.Equal(12L, exception.Data["currentVersion"]);
        }
    }

    private static Mock<IAuthenticationHeaderAccessor> CreateAuthentication()
    {
        var authentication = new Mock<IAuthenticationHeaderAccessor>(MockBehavior.Strict);
        authentication
            .Setup(item => item.GetAuthenticationHeader(AuthorizationType.User))
            .ReturnsAsync(new AuthenticationHeaderValue("Bearer", "user-token"));
        return authentication;
    }

    private static TravelItineraryClient CreateClient(RecordingHandler handler, IAuthenticationHeaderAccessor authentication)
        => new(new HttpClient(handler), authentication, Options.Create(new TravelCalendarOptions { Url = "https://calendar.test/" }));

    private static HttpResponseMessage ItineraryResponse() => new(HttpStatusCode.OK)
    {
        Content = new StringContent("""
            {"id":"11111111-1111-4111-8111-111111111111","eventId":"11111111-1111-4111-8111-111111111111","ownerUserId":"22222222-2222-4222-8222-222222222222","version":1,"defaultTimeZoneId":null,"stops":[{"id":"33333333-3333-4333-8333-333333333333","order":0,"name":"Airport","kind":"Airport","location":{"lat":52.1,"lng":21.0},"address":null,"timeZoneId":"Europe/Warsaw","arriveAt":null,"departAt":null,"notes":null,"hotelRef":null}],"legs":[],"places":[],"timeline":[],"warnings":[],"totals":{"totalDistanceMeters":0,"transitSeconds":0,"staySeconds":0,"gapSeconds":0,"byMode":[],"costByCurrency":[]},"createdAtUtc":"2026-11-01T00:00:00Z","updatedAtUtc":"2026-11-01T00:00:00Z"}
            """, Encoding.UTF8, "application/json"),
    };

    private sealed class RecordingHandler(HttpResponseMessage response) : HttpMessageHandler
    {
        public HttpMethod? Method { get; private set; }
        public Uri? RequestUri { get; private set; }
        public AuthenticationHeaderValue? Authorization { get; private set; }
        public string? RequestBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Method = request.Method;
            RequestUri = request.RequestUri;
            Authorization = request.Headers.Authorization;
            RequestBody = request.Content is null ? null : await request.Content.ReadAsStringAsync(cancellationToken);
            return response;
        }
    }
}
