namespace Defender.Portal.WebUI.OAuth;

public static class PortalOAuthScopes
{
    public const string Read = "mcp:portal:read";
    public const string CalendarWrite = "mcp:calendar:write";
    public const string CalendarDelete = "mcp:calendar:delete";
    public const string BudgetWrite = "mcp:budget:write";
    public const string BudgetDelete = "mcp:budget:delete";
    public const string TravelWrite = "mcp:travel:write";
    public const string TravelDelete = "mcp:travel:delete";
    public const string GarageWrite = "mcp:garage:write";
    public const string GarageDelete = "mcp:garage:delete";

    public static readonly string[] All = [Read, CalendarWrite, CalendarDelete, BudgetWrite, BudgetDelete, TravelWrite, TravelDelete, GarageWrite, GarageDelete];

    // MCP clients rarely request offline_access, but without it OpenIddict issues no refresh token.
    public static string[] Grant(IEnumerable<string> requestedScopes) =>
        [.. requestedScopes.Append(OpenIddict.Abstractions.OpenIddictConstants.Scopes.OfflineAccess).Distinct(StringComparer.Ordinal)];
}
