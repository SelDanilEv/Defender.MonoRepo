using System.Text;
using System.Text.Json.Serialization;
using Defender.Common.Enums;
using Defender.Common.Errors;
using Defender.Common.Exceptions;
using Defender.Common.Extension;
using Defender.Common.Helpers;
using Defender.Portal.Application.Configuration.Extension;
using Defender.Portal.Application.Modules.Telegram;
using Defender.Portal.Infrastructure.Clients.CarService;
using Defender.Portal.Infrastructure.Clients.TravelCalendar;
using Defender.Portal.WebUI.ErrorMapping;
using Defender.Portal.WebUI.OAuth;
using Defender.Portal.WebUI.Telegram;
using FluentValidation.AspNetCore;
using Hellang.Middleware.ProblemDetails;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using ClaimTypes = Defender.Common.Consts.ClaimTypes;
using ProblemDetailsOptions = Hellang.Middleware.ProblemDetails.ProblemDetailsOptions;

namespace Defender.Portal.WebUI;

public static class ConfigureServices
{
    public static IServiceCollection AddWebUIServices(
        this IServiceCollection services,
        IWebHostEnvironment environment,
        IConfiguration configuration
    )
    {
        services.AddCommonServices(configuration);

        services.AddApplicationOptions(configuration);
        services.Configure<TelegramOptions>(configuration.GetSection(TelegramOptions.SectionName));

        services.AddHttpContextAccessor();

        services.AddProblemDetails(options => ConfigureProblemDetails(options, environment));

        services.AddJwtAuthentication(configuration);

        services.AddPortalOAuth(configuration, environment);

        services.AddSwagger();

        services.AddFluentValidationAutoValidation();

        services
            .AddControllers()
            .AddJsonOptions(ConfigureJsonOptions);

        services.Configure<ApiBehaviorOptions>(options =>
            options.SuppressModelStateInvalidFilter = true
        );

        return services;
    }

    public static void ConfigureJsonOptions(JsonOptions options)
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.DefaultIgnoreCondition =
            JsonIgnoreCondition.WhenWritingNull;
    }

    private static IServiceCollection AddJwtAuthentication(
        this IServiceCollection services,
        IConfiguration configuration
    )
    {
        services
            .AddAuthentication(auth =>
            {
                auth.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                auth.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
            })
            .AddJwtBearer(options =>
            {
                options.RequireHttpsMetadata = false;
                options.SaveToken = true;
                options.TokenValidationParameters = new TokenValidationParameters()
                {
                    NameClaimType = ClaimTypes.NameIdentifier,
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidIssuer = configuration["JwtTokenIssuer"],
                    ValidAudience = configuration["JwtTokenAudience"],
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(
                        Encoding.UTF8.GetBytes(SecretsHelper.GetSecretSync(Secret.JwtSecret, true))
                    ),
                };
                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        if (string.IsNullOrWhiteSpace(context.Token))
                        {
                            context.Token = PortalAuthenticationTokenResolver.ResolveAndForward(
                                context.Request
                            );
                        }

                        return Task.CompletedTask;
                    }
                };
            });

        return services;
    }

    private static IServiceCollection AddSwagger(this IServiceCollection services)
    {
        services.AddSwaggerGen(options =>
        {
            options.UseInlineDefinitionsForEnums();
            options.SwaggerDoc(
                "v1",
                new OpenApiInfo
                {
                    Version = "v1",
                    Title = "Defender Portal",
                    Description = "UI for Defender ecosystem",
                }
            );

            options.AddSecurityDefinition(
                "Bearer",
                new OpenApiSecurityScheme()
                {
                    Name = "Authorization",
                    Type = SecuritySchemeType.Http,
                    Scheme = "Bearer",
                    BearerFormat = "JWT",
                    In = ParameterLocation.Header,
                    Description =
                        "JWT Authorization header using the Bearer scheme. \r\n\r\n Enter your token in the text input below.\r\n\r\nExample: \"1sample\"",
                }
            );

            options.AddSecurityRequirement(
                document => new OpenApiSecurityRequirement
                {
                    {
                        new OpenApiSecuritySchemeReference("Bearer", document, null),
                        new System.Collections.Generic.List<string>()
                    },
                }
            );
        });

        return services;
    }

    private static void ConfigureProblemDetails(
        ProblemDetailsOptions options,
        IWebHostEnvironment environment
    )
    {
        options.IncludeExceptionDetails = (ctx, ex) => environment.IsLocalOrDevelopment();

        options.Map<ServiceException>(exception =>
        {
            var problemDetails = new ProblemDetails();
            problemDetails.Detail = ErrorMappingHelper.MapErrorCode(exception.Message);
            problemDetails.Status = StatusCodes.Status400BadRequest;
            return problemDetails;
        });

        options.Map<TravelCalendarUpstreamException>(exception =>
        {
            var problemDetails = new ProblemDetails { Detail = exception.Message, Status = exception.Status };
            if (exception.Code != null)
            {
                problemDetails.Extensions["code"] = exception.Code;
            }
            return problemDetails;
        });

        options.Map<CarServiceUpstreamException>(exception =>
        {
            var problemDetails = new ProblemDetails
            {
                Detail = exception.Detail,
                Status = exception.Status,
            };
            if (exception.Code != null)
            {
                problemDetails.Extensions["code"] = exception.Code;
            }

            return problemDetails;
        });

        options.Map<Exception>(exception =>
        {
            var problemDetails = new ProblemDetails();
            problemDetails.Detail = UIErrorCodes.UnhandledError.ToString();
            problemDetails.Status = StatusCodes.Status500InternalServerError;
            return problemDetails;
        });
    }
}
