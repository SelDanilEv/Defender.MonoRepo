using Defender.Portal.WebUI.OAuth;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Moq;
using OpenIddict.Server;

namespace Defender.Portal.Tests.Services;

public class PortalOpenIddictServerOptionsTests
{
    private const string McpResourceUri = "https://mcp.coded-by-danil.dev/mcp";

    [Fact]
    public void Configure_WhenMcpResourceUriIsConfigured_RegistersItAsAllowedResource()
    {
        var options = Configure();

        Assert.Contains(new Uri(McpResourceUri), options.Resources);
    }

    [Fact]
    public void Configure_WhenCalled_IgnoresPerClientResourcePermissions()
    {
        var options = Configure();

        Assert.True(options.IgnoreResourcePermissions);
    }

    private static OpenIddictServerOptions Configure()
    {
        var environment = new Mock<IHostEnvironment>();
        environment.SetupGet(e => e.EnvironmentName).Returns(Environments.Development);
        var portalOptions = Options.Create(new PortalOAuthOptions
        {
            Issuer = "https://portal.coded-by-danil.dev/",
            McpResourceUri = McpResourceUri,
            McpAudience = "defender-mcp",
            BffAudience = "defender-portal",
        });
        var serverOptions = new OpenIddictServerOptions();

        new PortalOpenIddictServerOptions(environment.Object, portalOptions).Configure(serverOptions);

        return serverOptions;
    }
}
