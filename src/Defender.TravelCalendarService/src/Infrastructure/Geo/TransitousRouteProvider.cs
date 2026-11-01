using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Domain.Enums;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure.Geo;

public sealed class TransitousRouteProvider(ITransitousClient client, ITransitousQuotaStore quotaStore, IOptions<GeoOptions> options, IGeoClock clock)
{
    public const string BudgetExhaustedNotice = "TransitousBudgetExhausted";
    public const string UnavailableNotice = "TransitousUnavailable";

    public async Task<RoutePreviewResponse> RouteAsync(IReadOnlyList<GeoPointDto> points, DateTimeOffset? departAt, CancellationToken ct)
    {
        if (!options.Value.TransitousEnabled) return RouteGeometry.Straight(points, UnavailableNotice);
        var path = new List<GeoPointDto>();
        var totalDuration = 0;
        var time = departAt ?? clock.UtcNow;
        for (var i = 1; i < points.Count; i++)
        {
            var reservation = await quotaStore.TryReserveAsync(options.Value.TransitousDailyBudget, ct);
            if (reservation == TransitousQuotaReservationResult.Exhausted) return RouteGeometry.Straight(points, BudgetExhaustedNotice);
            if (reservation != TransitousQuotaReservationResult.Reserved) return RouteGeometry.Straight(points, UnavailableNotice);
            RoutedPath? plan;
            try
            {
                plan = await client.PlanAsync(points[i - 1], points[i], time.AddSeconds(totalDuration), ct);
            }
            catch (GeoProviderException)
            {
                return RouteGeometry.Straight(points, UnavailableNotice);
            }

            if (plan is null) return RouteGeometry.Straight(points, UnavailableNotice);
            path.AddRange(path.Count > 0 && path[^1] == plan.Points[0] ? plan.Points.Skip(1) : plan.Points);
            totalDuration += plan.DurationSeconds;
        }

        return RouteGeometry.Build(RouteSource.Transitous, path, (int)Math.Round(GeoMath.PathLengthMeters(path)), totalDuration, false);
    }
}
