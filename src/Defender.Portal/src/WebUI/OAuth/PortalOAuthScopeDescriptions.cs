namespace Defender.Portal.WebUI.OAuth;

public enum PortalOAuthScopeRisk
{
    Read = 0,
    Write = 1,
    Delete = 2,
    Unknown = 3,
}

public enum PortalOAuthScopeArea
{
    Portal,
    Calendar,
    Budget,
    Travel,
    Garage,
    Custom,
}

public sealed record PortalOAuthScopeDescription(
    string Label,
    string Description,
    PortalOAuthScopeRisk Risk,
    PortalOAuthScopeArea Area);

public static class PortalOAuthScopeDescriptions
{
    private static readonly Dictionary<string, PortalOAuthScopeDescription> Known = new(StringComparer.Ordinal)
    {
        [PortalOAuthScopes.Read] = new(
            "View Portal data",
            "Read your calendar, budget and travel information.",
            PortalOAuthScopeRisk.Read,
            PortalOAuthScopeArea.Portal),
        [PortalOAuthScopes.CalendarWrite] = new(
            "Edit calendar events",
            "Create and change events in your calendar.",
            PortalOAuthScopeRisk.Write,
            PortalOAuthScopeArea.Calendar),
        [PortalOAuthScopes.CalendarDelete] = new(
            "Delete calendar events",
            "Permanently remove events from your calendar.",
            PortalOAuthScopeRisk.Delete,
            PortalOAuthScopeArea.Calendar),
        [PortalOAuthScopes.BudgetWrite] = new(
            "Edit budget",
            "Create and change regular expenses and reviews.",
            PortalOAuthScopeRisk.Write,
            PortalOAuthScopeArea.Budget),
        [PortalOAuthScopes.BudgetDelete] = new(
            "Delete budget items",
            "Permanently remove regular expenses and reviews.",
            PortalOAuthScopeRisk.Delete,
            PortalOAuthScopeArea.Budget),
        [PortalOAuthScopes.TravelWrite] = new(
            "Edit travel plans",
            "Create and change places, stops and legs of your trips.",
            PortalOAuthScopeRisk.Write,
            PortalOAuthScopeArea.Travel),
        [PortalOAuthScopes.TravelDelete] = new(
            "Delete travel plans",
            "Permanently remove places, stops and legs of your trips.",
            PortalOAuthScopeRisk.Delete,
            PortalOAuthScopeArea.Travel),
        [PortalOAuthScopes.GarageWrite] = new(
            "Edit My Garage",
            "Create and change vehicles, maintenance items, service history and insurance policies.",
            PortalOAuthScopeRisk.Write,
            PortalOAuthScopeArea.Garage),
        [PortalOAuthScopes.GarageDelete] = new(
            "Delete My Garage records",
            "Permanently remove maintenance items, service history and insurance policies.",
            PortalOAuthScopeRisk.Delete,
            PortalOAuthScopeArea.Garage),
    };

    public static PortalOAuthScopeDescription Describe(string scope) =>
        Known.TryGetValue(scope, out var description)
            ? description
            : new PortalOAuthScopeDescription(
                scope,
                "Custom permission requested by the client.",
                PortalOAuthScopeRisk.Unknown,
                PortalOAuthScopeArea.Custom);
}
