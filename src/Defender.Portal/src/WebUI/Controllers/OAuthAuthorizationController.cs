using System.Security.Claims;
using Defender.Portal.WebUI.OAuth;
using Microsoft.AspNetCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using OpenIddict.Abstractions;
using OpenIddict.Server.AspNetCore;

namespace Defender.Portal.WebUI.Controllers;

[ApiExplorerSettings(IgnoreApi = true)]
public sealed class OAuthAuthorizationController(IOptions<PortalOAuthOptions> portalOAuthOptions) : Controller
{
    [HttpGet("~/oauth/authorize")]
    [HttpPost("~/oauth/authorize")]
    public IActionResult Authorize([FromForm] string? consent)
    {
        var request = HttpContext.GetOpenIddictServerRequest();
        if (request is null)
        {
            return BadRequest();
        }

        if (User.Identity?.IsAuthenticated != true)
        {
            var returnUrl = $"{Request.PathBase}{Request.Path}{Request.QueryString}";
            return Redirect($"/welcome/login?returnUrl={Uri.EscapeDataString(returnUrl)}");
        }

        if (string.Equals(consent, "deny", StringComparison.Ordinal))
        {
            return Forbid(OpenIddictServerAspNetCoreDefaults.AuthenticationScheme);
        }

        if (!string.Equals(consent, "approve", StringComparison.Ordinal))
        {
            return Content(RenderConsentPage(request.ClientId, request.GetScopes()), "text/html");
        }

        var subject = User.FindFirstValue(Defender.Common.Consts.ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(subject))
        {
            return Forbid(OpenIddictServerAspNetCoreDefaults.AuthenticationScheme);
        }

        var identity = new ClaimsIdentity(OpenIddictServerAspNetCoreDefaults.AuthenticationScheme);
        identity.SetClaim(OpenIddictConstants.Claims.Subject, subject);
        identity.SetClaim(OpenIddictConstants.Claims.Name, User.Identity.Name);

        var principal = new ClaimsPrincipal(identity);
        principal.SetScopes(PortalOAuthScopes.Grant(request.GetScopes()));
        principal.SetResources(portalOAuthOptions.Value.McpAudience);

        return SignIn(principal, OpenIddictServerAspNetCoreDefaults.AuthenticationScheme);
    }

    private string RenderConsentPage(string? clientId, IEnumerable<string> scopes)
    {
        var authorizationParameters = Request.Query.SelectMany(parameter =>
            parameter.Value.Select(value => KeyValuePair.Create(parameter.Key, value ?? string.Empty)));

        return OAuthConsentPage.Render(
            $"{Request.PathBase}{Request.Path}{Request.QueryString}",
            clientId,
            User.Identity?.Name,
            scopes,
            authorizationParameters);
    }
}
