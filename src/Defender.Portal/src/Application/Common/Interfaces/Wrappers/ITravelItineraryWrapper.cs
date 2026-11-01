namespace Defender.Portal.Application.Common.Interfaces.Wrappers;

public interface ITravelItineraryWrapper
{
    Task<TResponse> SendAsync<TResponse>(HttpMethod method, string path, object? request, CancellationToken ct = default);
}
