using Defender.TravelCalendarService.Application.Common.Interfaces.Services;
using Defender.TravelCalendarService.Application.Defaults;
using Defender.TravelCalendarService.Application.Services.Itinerary;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace Defender.TravelCalendarService.Application;

public static class ConfigureServices
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<TravelCalendarDefaultsFactory>();
        services.AddScoped<ITravelCalendarService, Services.TravelCalendarService>();
        services.AddScoped<ITravelItineraryService, TravelItineraryService>();
        services.AddScoped<ItineraryRequestValidator>();
        services.AddValidatorsFromAssemblyContaining<TravelItineraryService>();
        return services;
    }
}
