using Defender.TravelCalendarService.Application.Common.Interfaces.Repositories;
using Defender.TravelCalendarService.Infrastructure.Repositories;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Defender.TravelCalendarService.Infrastructure;

public static class ConfigureServices
{
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton<ITravelCalendarRepository, TravelCalendarRepository>();
        services.AddSingleton<ITravelEventRepository, TravelEventRepository>();
        services.AddSingleton<ITravelItineraryRepository, TravelItineraryRepository>();
        services.AddGeoServices(configuration);
        return services;
    }
}
