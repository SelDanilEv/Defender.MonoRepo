namespace Defender.Portal.Infrastructure.Clients.TravelCalendar;

public interface ITravelItineraryClient
{
    Task<TResponse> SendAsync<TResponse>(HttpMethod method, string path, object? request, CancellationToken ct = default);
}
