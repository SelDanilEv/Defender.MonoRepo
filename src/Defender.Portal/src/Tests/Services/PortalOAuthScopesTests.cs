using Defender.Portal.WebUI.OAuth;
using OpenIddict.Abstractions;

namespace Defender.Portal.Tests.Services;

public class PortalOAuthScopesTests
{
    [Fact]
    public void Grant_WhenOfflineAccessNotRequested_AddsOfflineAccess()
    {
        var granted = PortalOAuthScopes.Grant([PortalOAuthScopes.Read, PortalOAuthScopes.TravelWrite]);

        Assert.Equal(
            [PortalOAuthScopes.Read, PortalOAuthScopes.TravelWrite, OpenIddictConstants.Scopes.OfflineAccess],
            granted);
    }

    [Fact]
    public void Grant_WhenOfflineAccessAlreadyRequested_KeepsSingleEntry()
    {
        var granted = PortalOAuthScopes.Grant([OpenIddictConstants.Scopes.OfflineAccess, PortalOAuthScopes.Read]);

        Assert.Single(granted, scope => scope == OpenIddictConstants.Scopes.OfflineAccess);
    }
}
