using Defender.Portal.WebUI.OAuth;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using OpenIddict.Abstractions;
using OpenIddict.Server;
using OpenIddict.Server.AspNetCore;

namespace Defender.Portal.Tests.Services;

public class PortalOAuthOptionsTests
{
    [Fact]
    public void Validate_WhenMcpResourceUriIsHttps_ReturnsSuccess()
    {
        var options = new PortalOAuthOptions
        {
            Issuer = "https://portal.coded-by-danil.dev",
            McpResourceUri = "https://mcp.coded-by-danil.dev/mcp",
            McpAudience = "defender-mcp",
            BffAudience = "defender-api",
        };

        Assert.True(options.Validate().Succeeded);
    }

    [Fact]
    public void Validate_WhenLocalHttpUrisAreLoopbackAndLocalModeIsEnabled_ReturnsSuccess()
    {
        var options = new PortalOAuthOptions
        {
            Issuer = "http://localhost:47053",
            McpResourceUri = "http://127.0.0.1:47056/mcp",
            McpAudience = "defender-mcp",
            BffAudience = "defender-api",
        };

        Assert.True(options.Validate(allowInsecureLocal: true).Succeeded);
        Assert.False(options.Validate().Succeeded);

        var nonLoopbackOptions = new PortalOAuthOptions
        {
            Issuer = "http://portal.example.com",
            McpResourceUri = options.McpResourceUri,
            McpAudience = options.McpAudience,
            BffAudience = options.BffAudience,
        };

        Assert.False(nonLoopbackOptions.Validate(allowInsecureLocal: true).Succeeded);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Dev")]
    [InlineData("Debug")]
    [InlineData("Local")]
    public void AddPortalOAuth_WhenRunningLocally_AllowsLoopbackHttpOAuthUris(string environmentName)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(
            [
                new KeyValuePair<string, string?>("PortalOAuth:Issuer", "http://localhost:47053"),
                new KeyValuePair<string, string?>("PortalOAuth:McpResourceUri", "http://127.0.0.1:47056/mcp"),
                new KeyValuePair<string, string?>("PortalOAuth:McpAudience", "defender-mcp"),
                new KeyValuePair<string, string?>("PortalOAuth:BffAudience", "defender-api"),
            ])
            .Build();
        var services = new ServiceCollection();

        services.AddPortalOAuth(configuration, new TestHostEnvironment { EnvironmentName = environmentName });
        var provider = services.BuildServiceProvider();
        var options = provider.GetRequiredService<IOptions<PortalOAuthOptions>>().Value;

        Assert.Equal("http://localhost:47053", options.Issuer);
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Prod")]
    public void AddPortalOAuth_WhenRunningOutsideLocalEnvironments_RejectsLoopbackHttpOAuthUris(string environmentName)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(
            [
                new KeyValuePair<string, string?>("PortalOAuth:Issuer", "http://localhost:47053"),
                new KeyValuePair<string, string?>("PortalOAuth:McpResourceUri", "http://127.0.0.1:47056/mcp"),
                new KeyValuePair<string, string?>("PortalOAuth:McpAudience", "defender-mcp"),
                new KeyValuePair<string, string?>("PortalOAuth:BffAudience", "defender-api"),
            ])
            .Build();
        var services = new ServiceCollection();
        services.AddPortalOAuth(configuration, new TestHostEnvironment { EnvironmentName = environmentName });
        var provider = services.BuildServiceProvider();

        Assert.Throws<OptionsValidationException>(() =>
            provider.GetRequiredService<IOptions<PortalOAuthOptions>>().Value);
    }

    [Fact]
    public void AddPortalOAuth_RegistersOAuthOptions()
    {
        var services = new ServiceCollection();
        services.AddPortalOAuth(BuildConfiguration(), new TestHostEnvironment());
        var provider = services.BuildServiceProvider();

        var options = provider.GetRequiredService<Microsoft.Extensions.Options.IOptions<PortalOAuthOptions>>().Value;

        Assert.Equal("defender-mcp", options.McpAudience);
    }

    [Fact]
    public void AddPortalOAuth_RegistersOpenIddictApplicationManager()
    {
        var services = new ServiceCollection();

        services.AddPortalOAuth(BuildConfiguration(), new TestHostEnvironment());

        Assert.Contains(services, item => item.ServiceType == typeof(IOpenIddictApplicationManager));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Dev")]
    [InlineData("Debug")]
    [InlineData("Local")]
    public void AddPortalOAuth_WhenRunningLocally_DisablesTransportSecurityRequirement(string environmentName)
    {
        var services = new ServiceCollection();
        services.AddPortalOAuth(BuildConfiguration(), new TestHostEnvironment { EnvironmentName = environmentName });
        var provider = services.BuildServiceProvider();

        var options = provider.GetRequiredService<IOptions<OpenIddictServerAspNetCoreOptions>>().Value;

        Assert.True(options.DisableTransportSecurityRequirement);
    }

    [Fact]
    public void AddPortalOAuth_WhenRunningInProduction_RequiresTransportSecurity()
    {
        var services = new ServiceCollection();
        services.AddPortalOAuth(BuildConfiguration(), new TestHostEnvironment { EnvironmentName = "Production" });
        var provider = services.BuildServiceProvider();

        var options = provider.GetRequiredService<IOptions<OpenIddictServerAspNetCoreOptions>>().Value;

        Assert.False(options.DisableTransportSecurityRequirement);
    }

    [Fact]
    public void Configure_WhenDevelopmentSecretsAreMissing_UsesEphemeralCredentials()
    {
        var options = new OpenIddictServerOptions();
        var sut = new PortalOpenIddictServerOptions(
            new TestHostEnvironment(),
            Options.Create(new PortalOAuthOptions
            {
                Issuer = "https://portal.coded-by-danil.dev",
                McpResourceUri = "https://mcp.coded-by-danil.dev/mcp",
                McpAudience = "defender-mcp",
                BffAudience = "defender-api",
            }));

        sut.Configure(options);

        Assert.True(options.DisableAccessTokenEncryption);
        Assert.Single(options.SigningCredentials);
        Assert.Single(options.EncryptionCredentials);
    }

    [Fact]
    public void Configure_WhenLocalSecretsAreMissing_UsesEphemeralCredentials()
    {
        // The local docker-compose profile runs every service with
        // ASPNETCORE_ENVIRONMENT=Local, not "Development" — GetRsaKey must
        // treat that the same way (IsLocalOrDevelopment), or it throws
        // trying to PEM-parse an empty secret on every local request.
        var options = new OpenIddictServerOptions();
        var sut = new PortalOpenIddictServerOptions(
            new TestHostEnvironment { EnvironmentName = "Local" },
            Options.Create(new PortalOAuthOptions
            {
                Issuer = "https://portal.coded-by-danil.dev",
                McpResourceUri = "https://mcp.coded-by-danil.dev/mcp",
                McpAudience = "defender-mcp",
                BffAudience = "defender-api",
            }));

        sut.Configure(options);

        Assert.True(options.DisableAccessTokenEncryption);
        Assert.Single(options.SigningCredentials);
        Assert.Single(options.EncryptionCredentials);
    }

    [Fact]
    public void Configure_WhenCalled_RegistersBudgetTravelAndGarageScopesAlongsideExistingMcpScopes()
    {
        var options = new OpenIddictServerOptions();
        var sut = new PortalOpenIddictServerOptions(
            new TestHostEnvironment(),
            Options.Create(new PortalOAuthOptions
            {
                Issuer = "https://portal.coded-by-danil.dev",
                McpResourceUri = "https://mcp.coded-by-danil.dev/mcp",
                McpAudience = "defender-mcp",
                BffAudience = "defender-api",
            }));

        sut.Configure(options);

        Assert.Contains("mcp:portal:read", options.Scopes);
        Assert.Contains("mcp:calendar:write", options.Scopes);
        Assert.Contains("mcp:calendar:delete", options.Scopes);
        Assert.Contains("mcp:budget:write", options.Scopes);
        Assert.Contains("mcp:budget:delete", options.Scopes);
        Assert.Contains("mcp:travel:write", options.Scopes);
        Assert.Contains("mcp:travel:delete", options.Scopes);
        Assert.Contains("mcp:garage:write", options.Scopes);
        Assert.Contains("mcp:garage:delete", options.Scopes);
        Assert.Contains(PortalOAuthScopes.BudgetWrite, PortalOAuthScopes.All);
        Assert.Contains(PortalOAuthScopes.BudgetDelete, PortalOAuthScopes.All);
        Assert.Contains("mcp:travel:write", PortalOAuthScopes.All);
        Assert.Contains("mcp:travel:delete", PortalOAuthScopes.All);
        Assert.Contains("mcp:garage:write", PortalOAuthScopes.All);
        Assert.Contains("mcp:garage:delete", PortalOAuthScopes.All);
    }

    private static IConfiguration BuildConfiguration() => new ConfigurationBuilder()
        .AddInMemoryCollection(
        [
            new KeyValuePair<string, string?>("PortalOAuth:Issuer", "https://portal.coded-by-danil.dev"),
            new KeyValuePair<string, string?>("PortalOAuth:McpResourceUri", "https://mcp.coded-by-danil.dev/mcp"),
            new KeyValuePair<string, string?>("PortalOAuth:McpAudience", "defender-mcp"),
            new KeyValuePair<string, string?>("PortalOAuth:BffAudience", "defender-api"),
        ])
        .Build();

    private sealed class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;

        public string ApplicationName { get; set; } = "Defender.Portal.Tests";

        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
