using System.Reflection;
using Defender.Portal.WebUI.Controllers;
using Defender.Portal.WebUI.OAuth;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Defender.Portal.Tests.Controllers;

public class OAuthAuthorizationControllerTests
{
    [Fact]
    public void RenderConsentPage_WhenAuthorizationQueryExists_IncludesHiddenAuthorizationParameters()
    {
        var controller = new OAuthAuthorizationController(Options.Create(new PortalOAuthOptions()))
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext(),
            },
        };
        controller.HttpContext.Request.QueryString = new QueryString("?client_id=defender-mcp&redirect_uri=http%3A%2F%2F127.0.0.1%3A43123%2Fcallback&response_type=code");
        var renderConsentPage = typeof(OAuthAuthorizationController).GetMethod(
            "RenderConsentPage",
            BindingFlags.Instance | BindingFlags.NonPublic)!;

        var html = Assert.IsType<string>(renderConsentPage.Invoke(controller, ["defender-mcp", new[] { "mcp:calendar:write" }]));

        Assert.Contains("<input type=\"hidden\" name=\"client_id\" value=\"defender-mcp\">", html);
        Assert.Contains("<input type=\"hidden\" name=\"redirect_uri\" value=\"http://127.0.0.1:43123/callback\">", html);
    }

    [Fact]
    public void RenderConsentPage_WhenOutputIsRendered_IsSelfContainedHtml()
    {
        var html = RenderConsentPage("defender-mcp", PortalOAuthScopes.All);

        Assert.DoesNotContain("<script", html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("http://", html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("https://", html, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("<style>", html);
        Assert.Contains("<title>Authorize access - Defender Portal</title>", html);
    }

    [Fact]
    public void RenderConsentPage_WhenClientIdContainsMarkup_EncodesIt()
    {
        var html = RenderConsentPage("<script>alert(1)</script>", ["mcp:portal:read"]);

        Assert.DoesNotContain("<script>alert(1)</script>", html);
        Assert.Contains("&lt;script&gt;alert(1)&lt;/script&gt;", html);
    }

    [Fact]
    public void RenderConsentPage_WhenQueryContainsMarkup_EncodesKeysAndValues()
    {
        var html = RenderConsentPage("defender-mcp", [], "?%22%3E%3Cb%3Ex=%22%3E%3Ci%3Ey");

        Assert.DoesNotContain("<b>", html);
        Assert.DoesNotContain("<i>", html);
    }

    [Fact]
    public void RenderConsentPage_WhenRendered_PostsConsentWithApproveAndDenyButtons()
    {
        var html = RenderConsentPage("defender-mcp", ["mcp:portal:read"]);

        Assert.Contains("name=\"consent\" value=\"approve\"", html);
        Assert.Contains("name=\"consent\" value=\"deny\"", html);
    }

    [Fact]
    public void RenderConsentPage_WhenKnownScopesRequested_ShowsLabelsDescriptionsAndRisk()
    {
        var html = RenderConsentPage("defender-mcp", [PortalOAuthScopes.TravelDelete, PortalOAuthScopes.Read, PortalOAuthScopes.BudgetWrite]);

        Assert.Contains("Delete travel plans", html);
        Assert.Contains("View Portal data", html);
        Assert.Contains("risk-delete", html);
        Assert.Contains("risk-write", html);
        Assert.Contains("risk-read", html);
        Assert.True(html.IndexOf("risk-read", StringComparison.Ordinal) < html.IndexOf("risk-write", StringComparison.Ordinal));
        Assert.True(html.IndexOf("risk-write", StringComparison.Ordinal) < html.IndexOf("risk-delete", StringComparison.Ordinal));
    }

    [Fact]
    public void RenderConsentPage_WhenGarageScopesRequested_ShowsGarageLabelsAndRisk()
    {
        var html = RenderConsentPage("defender-mcp", [PortalOAuthScopes.GarageDelete, PortalOAuthScopes.GarageWrite]);

        Assert.Contains("Edit My Garage", html);
        Assert.Contains("Delete My Garage records", html);
        Assert.Contains("risk-write", html);
        Assert.Contains("risk-delete", html);
        Assert.DoesNotContain("scope risk-unknown", html);
    }

    [Fact]
    public void RenderConsentPage_WhenUnknownScopeRequested_ShowsRawScopeWithNeutralStyle()
    {
        var html = RenderConsentPage("defender-mcp", ["custom:x"]);

        Assert.Contains("custom:x", html);
        Assert.Contains("risk-unknown", html);
    }

    [Fact]
    public void RenderConsentPage_WhenUserIsSignedIn_ShowsEncodedUserName()
    {
        var html = RenderConsentPage("defender-mcp", [], userName: "Danil <b>");

        Assert.Contains("Signed in as <strong>Danil &lt;b&gt;</strong>", html);
    }

    [Fact]
    public void RenderConsentPage_WhenUserIsAnonymous_OmitsSignedInLine()
    {
        var html = RenderConsentPage("defender-mcp", []);

        Assert.DoesNotContain("Signed in as", html);
    }

    [Fact]
    public void RenderConsentPage_WhenClientIdIsLong_CarriesFullNameInChipTitleAndClientIdLine()
    {
        const string longClientId = "mcp-a36b1fd2a049425daee69e3f78adf8e4";

        var html = RenderConsentPage(longClientId, PortalOAuthScopes.All);

        Assert.Contains($"title=\"{longClientId}\"", html);
        Assert.Contains($"<code>{longClientId}</code>", html);
        Assert.Contains($"Allow <span class=\"client\">{longClientId}</span> to access your Portal?", html);
    }

    [Fact]
    public void RenderConsentPage_WhenClientIdContainsMarkup_EncodesChipTitleAttribute()
    {
        var html = RenderConsentPage("a\"onmouseover=\"x", ["mcp:portal:read"]);

        Assert.DoesNotContain("title=\"a\"onmouseover", html);
        Assert.Contains("title=\"a&quot;onmouseover=&quot;x\"", html);
    }

    [Fact]
    public void RenderConsentPage_WhenClientIdMissing_OmitsClientIdLine()
    {
        var html = RenderConsentPage(null, ["mcp:portal:read"]);

        Assert.DoesNotContain("Client ID", html);
        Assert.Contains("MCP client", html);
    }

    [Fact]
    public void RenderConsentPage_WhenFourOrMoreScopesRequested_UsesTwoColumnScopeGrid()
    {
        var html = RenderConsentPage("defender-mcp", PortalOAuthScopes.All);

        Assert.Contains("class=\"scopes scopes-grid\"", html);
    }

    [Fact]
    public void RenderConsentPage_WhenFewerThanFourScopesRequested_UsesSingleColumnScopeList()
    {
        var html = RenderConsentPage("defender-mcp", [PortalOAuthScopes.Read, PortalOAuthScopes.BudgetWrite]);

        Assert.DoesNotContain("scopes-grid\"", html);
    }

    [Fact]
    public void RenderConsentPage_WhenAllScopesRequested_ListsEveryScopeInsideForm()
    {
        var html = RenderConsentPage("defender-mcp", PortalOAuthScopes.All);

        var formStart = html.IndexOf("<form", StringComparison.Ordinal);
        var formEnd = html.IndexOf("</form>", StringComparison.Ordinal);
        Assert.Equal(PortalOAuthScopes.All.Length, html[formStart..formEnd].Split("<li class=\"scope").Length - 1);
    }

    private static string RenderConsentPage(
        string? clientId,
        IEnumerable<string> scopes,
        string query = "?client_id=defender-mcp",
        string? userName = null)
    {
        var httpContext = new DefaultHttpContext();
        httpContext.Request.QueryString = new QueryString(query);
        if (userName is not null)
        {
            httpContext.User = new System.Security.Claims.ClaimsPrincipal(
                new System.Security.Claims.ClaimsIdentity(
                    [new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Name, userName)],
                    "test"));
        }

        var controller = new OAuthAuthorizationController(Options.Create(new PortalOAuthOptions()))
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
        };
        var method = typeof(OAuthAuthorizationController).GetMethod(
            "RenderConsentPage",
            BindingFlags.Instance | BindingFlags.NonPublic)!;

        return Assert.IsType<string>(method.Invoke(controller, [clientId, scopes]));
    }
}
