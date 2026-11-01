using System.Reflection;
using Defender.Common.Clients.BudgetTracker;
using Defender.Common.Clients.Identity;
using Defender.Common.Clients.RiskGames;
using Defender.Common.Clients.UserManagement;
using Defender.Common.Clients.Wallet;
using Defender.Portal.Application.Common.Interfaces.Repositories;
using Defender.Portal.Application.Common.Interfaces.Wrappers;
using Defender.Portal.Application.Configuration.Options;
using Defender.Portal.Application.Modules.Telegram;
using Defender.Portal.Infrastructure.Clients.BudgetTracker;
using Defender.Portal.Infrastructure.Clients.CarService;
using Defender.Portal.Infrastructure.Clients.HealthCare;
using Defender.Portal.Infrastructure.Clients.TravelCalendar;
using Defender.Portal.Infrastructure.Clients.Telegram;
using Defender.Portal.Infrastructure.Clients.Identity;
using Defender.Portal.Infrastructure.Clients.PersonalFoodAdvisor;
using Defender.Portal.Infrastructure.Clients.RiskGames;
using Defender.Portal.Infrastructure.Clients.UserManagement;
using Defender.Portal.Infrastructure.Clients.Wallet;
using Defender.Portal.Infrastructure.Repositories;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Defender.Portal.Infrastructure;

public static class ConfigureServices
{
    public static IServiceCollection AddInfrastructureServices(
        this IServiceCollection services)
    {
        services.AddAutoMapper(_ => { }, Assembly.GetExecutingAssembly());

        services
            .RegisterRepositories()
            .RegisterApiClients()
            .RegisterClientWrappers();

        return services;
    }

    private static IServiceCollection RegisterClientWrappers(this IServiceCollection services)
    {
        services.AddTransient<IIdentityWrapper, IdentityWrapper>();
        services.AddTransient<IUserManagementWrapper, UserManagementWrapper>();
        services.AddTransient<IWalletWrapper, WalletWrapper>();
        services.AddTransient<IRiskGamesWrapper, RiskGamesWrapper>();
        services.AddTransient<IBudgetTrackerWrapper, BudgetTrackerWrapper>();
        services.AddTransient<IPersonalFoodAdvisorWrapper, PersonalFoodAdvisorWrapper>();
        services.AddTransient<IHealthCareWrapper, HealthCareWrapper>();
        services.AddTransient<ITravelCalendarWrapper, TravelCalendarWrapper>();
        services.AddTransient<ITravelItineraryWrapper, TravelItineraryWrapper>();
        services.AddTransient<ICarServiceWrapper, CarServiceWrapper>();

        //services.AddHostedService<KeepAliveHostedService>();

        return services;
    }

    private static IServiceCollection RegisterRepositories(this IServiceCollection services)
    {
        services.AddSingleton<IUserActivityRepository, UserActivityRepository>();
        services.AddSingleton<ITelegramAccountLinkRepository, TelegramAccountLinkRepository>();
        services.AddSingleton<ITelegramWebhookReceiptRepository, TelegramWebhookReceiptRepository>();
        services.AddSingleton<ITelegramLinkHandoffRepository, TelegramLinkHandoffRepository>();

        return services;
    }

    private static IServiceCollection RegisterApiClients(
        this IServiceCollection services)
    {
        services.RegisterIdentityClient(
            (serviceProvider, client) =>
            {
                client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<IdentityOptions>>().Value.Url);
            });

        services.RegisterUserManagementClient(
            (serviceProvider, client) =>
            {
                client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<UserManagementOptions>>().Value.Url);
            });

        services.RegisterWalletClient(
            (serviceProvider, client) =>
            {
                client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<WalletOptions>>().Value.Url);
            });

        services.RegisterRiskGamesClient(
            (serviceProvider, client) =>
            {
                client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<RiskGamesOptions>>().Value.Url);
            });

        services.RegisterBudgetTrackerClient(
            (serviceProvider, client) =>
            {
                client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<BudgetTrackerOptions>>().Value.Url);
            });

        services.AddHttpClient<IPersonalFoodAdvisorClient, PersonalFoodAdvisorClient>((serviceProvider, client) =>
        {
            client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<PersonalFoodAdvisorOptions>>().Value.Url.TrimEnd('/') + "/");
        });

        services.AddHttpClient<IHealthCareClient, HealthCareClient>((serviceProvider, client) =>
        {
            client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<HealthCareOptions>>().Value.Url.TrimEnd('/') + "/");
        });

        services.AddHttpClient<ITravelCalendarClient, TravelCalendarClient>((serviceProvider, client) =>
        {
            client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<TravelCalendarOptions>>().Value.Url.TrimEnd('/') + "/");
        });

        services.AddHttpClient<ITravelItineraryClient, TravelItineraryClient>((serviceProvider, client) =>
        {
            client.BaseAddress = new Uri(serviceProvider.GetRequiredService<IOptions<TravelCalendarOptions>>().Value.Url.TrimEnd('/') + "/");
        });

        services.AddHttpClient<ICarServiceClient, CarServiceClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<CarServiceOptions>>().Value;
            client.BaseAddress = new Uri(options.Url);
            client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
        });

        services.AddHttpClient<ITelegramBotClient, TelegramBotClient>(client =>
        {
            client.BaseAddress = new Uri("https://api.telegram.org/");
            client.Timeout = TimeSpan.FromSeconds(10);
        });

        return services;
    }

}
