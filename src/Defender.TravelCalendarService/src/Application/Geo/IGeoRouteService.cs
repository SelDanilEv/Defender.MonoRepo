namespace Defender.TravelCalendarService.Application.Geo;

public interface IGeoRouteService
{
    Task<RoutePreviewResponse> PreviewAsync(RoutePreviewRequest request, CancellationToken ct);
}
