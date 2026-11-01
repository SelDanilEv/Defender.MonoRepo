using Defender.Common.Enums;
using Defender.Common.Helpers;
using Defender.DistributedCache.Configuration.Options;
using Defender.DistributedCache.Postgres.Extensions;
using Defender.TravelCalendarService.Application.Geo;
using Defender.TravelCalendarService.Infrastructure.Geo;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Defender.TravelCalendarService.Infrastructure;

public static class GeoServiceCollectionExtensions
{
    public static IServiceCollection AddGeoServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddPostgresDistributedCache(options =>
        {
            options.ConnectionString = SecretsHelper.GetSecretSync(Secret.DistributedCacheConnectionString, true);
            configuration.GetSection(nameof(DistributedCacheOptions)).Bind(options);
        });
        services.AddTransitousQuota();
        services.Configure<GeoOptions>(configuration.GetSection(nameof(GeoOptions)));
        services.AddSingleton<IGeoClock, SystemGeoClock>();
        services.AddSingleton<GeoRateLimiters>();
        services.AddGeoHttpClients();
        services.AddSingleton<TransitousRouteProvider>();
        services.AddTransient<GeoSearchService>();
        services.AddTransient<IGeoSearchService>(provider => ActivatorUtilities.CreateInstance<CachedGeoSearchService>(provider, provider.GetRequiredService<GeoSearchService>()));
        services.AddTransient<GeoRouteService>();
        services.AddTransient<IGeoRouteService>(provider => ActivatorUtilities.CreateInstance<CachedGeoRouteService>(provider, provider.GetRequiredService<GeoRouteService>()));
        return services;
    }

    public static IServiceCollection AddGeoHttpClients(this IServiceCollection services)
    {
        AddGeoHttpClient<IPhotonClient, PhotonClient>(services);
        AddGeoHttpClient<INominatimClient, NominatimClient>(services);
        AddGeoHttpClient<IFossgisOsrmClient, FossgisOsrmClient>(services);
        AddGeoHttpClient<ITransitousClient, TransitousClient>(services);
        return services;
    }

    private static void AddGeoHttpClient<TInterface, TImplementation>(IServiceCollection services)
        where TInterface : class
        where TImplementation : class, TInterface
    {
        services.AddHttpClient<TInterface, TImplementation>((provider, client) =>
            client.Timeout = TimeSpan.FromSeconds(provider.GetRequiredService<IOptions<GeoOptions>>().Value.RequestTimeoutSeconds))
            .RemoveAllLoggers();
    }
}
