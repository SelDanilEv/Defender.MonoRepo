using Defender.TravelCalendarService.Infrastructure.Geo;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Defender.TravelCalendarService.Infrastructure;

public static class GeoQuotaServiceCollectionExtensions
{
    public static IServiceCollection AddTransitousQuota(this IServiceCollection services)
    {
        services.TryAddSingleton<ITransitousQuotaStore, PostgresTransitousQuotaStore>();
        return services;
    }
}
