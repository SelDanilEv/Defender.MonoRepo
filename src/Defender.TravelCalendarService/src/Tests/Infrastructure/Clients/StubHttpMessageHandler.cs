using System.Net;
using System.Text;

namespace Defender.TravelCalendarService.Tests.Infrastructure.Clients;

public record RecordedRequest(Uri Uri, string UserAgent);

public sealed class StubHttpMessageHandler(Func<RecordedRequest, HttpResponseMessage> responder) : HttpMessageHandler
{
    public List<RecordedRequest> Requests { get; } = [];

    public static StubHttpMessageHandler Json(string json, HttpStatusCode status = HttpStatusCode.OK) => new(_ => JsonResponse(json, status));

    public static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var recorded = new RecordedRequest(request.RequestUri!, request.Headers.UserAgent.ToString());
        Requests.Add(recorded);
        return Task.FromResult(responder(recorded));
    }
}
