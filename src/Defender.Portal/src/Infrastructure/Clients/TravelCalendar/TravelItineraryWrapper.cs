using Defender.Common.Wrapper;
using Defender.Portal.Application.Common.Interfaces.Wrappers;

namespace Defender.Portal.Infrastructure.Clients.TravelCalendar;

public sealed class TravelItineraryWrapper(ITravelItineraryClient client) : BaseSwaggerWrapper, ITravelItineraryWrapper
{
    public Task<TResponse> SendAsync<TResponse>(HttpMethod method, string path, object? request, CancellationToken ct = default)
        => ExecuteUnsafelyAsync(() => client.SendAsync<TResponse>(method, path, request, ct));
}
