using System.Text.Encodings.Web;

namespace Defender.Portal.WebUI.OAuth;

public static class OAuthConsentPage
{
    private const string DefaultClientName = "MCP client";
    private const int MinScopesForGrid = 4;

    public static string Render(
        string formAction,
        string? clientId,
        string? userName,
        IEnumerable<string> scopes,
        IEnumerable<KeyValuePair<string, string>> authorizationParameters)
    {
        var clientName = string.IsNullOrWhiteSpace(clientId) ? DefaultClientName : clientId;
        var encodedClient = Encode(clientName);
        var encodedAction = Encode(formAction);
        var avatar = Encode(char.ToUpperInvariant(clientName[0]).ToString());
        var clientIdLine = string.IsNullOrWhiteSpace(clientId)
            ? string.Empty
            : $"""<p class="meta">Client ID<code>{encodedClient}</code></p>""";
        var signedIn = string.IsNullOrWhiteSpace(userName)
            ? string.Empty
            : $"""<p class="meta signed-in">Signed in as <strong>{Encode(userName)}</strong></p>""";
        var scopeDescriptions = scopes
            .Distinct(StringComparer.Ordinal)
            .Select(PortalOAuthScopeDescriptions.Describe)
            .OrderBy(description => description.Risk)
            .ToList();
        var scopeItems = string.Join(string.Empty, scopeDescriptions.Select(RenderScope));
        var scopeListClass = scopeDescriptions.Count >= MinScopesForGrid ? "scopes scopes-grid" : "scopes";
        var hiddenInputs = string.Join(string.Empty, authorizationParameters.Select(parameter =>
            $"""<input type="hidden" name="{Encode(parameter.Key)}" value="{Encode(parameter.Value)}">"""));

        return $$"""
            <!doctype html>
            <html lang="en">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
            <meta name="color-scheme" content="dark light">
            <meta name="robots" content="noindex">
            <title>Authorize access - Defender Portal</title>
            <style>
            :root {
              --bg: #070C27;
              --card: #111633;
              --border: rgba(203, 204, 210, 0.12);
              --text: #CBCCD2;
              --text-secondary: #9EA4C1;
              --heading: #FFFFFF;
              --primary: #8C7CF0;
              --primary-text: #B3A8F7;
              --info: #33C2FF;
              --warning: #FFA319;
              --error: #FF1943;
              --neutral: #9EA4C1;
              --row-bg: rgba(203, 204, 210, 0.04);
              --shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
              --glow-primary: rgba(140, 124, 240, 0.22);
              --glow-info: rgba(51, 194, 255, 0.14);
            }
            @media (prefers-color-scheme: light) {
              :root {
                --bg: #F2F5F9;
                --card: #FFFFFF;
                --border: rgba(34, 51, 84, 0.12);
                --text: #223354;
                --text-secondary: #6E759F;
                --heading: #223354;
                --primary-text: #6A5AE0;
                --info: #0B7FB8;
                --warning: #A86400;
                --error: #C4002B;
                --neutral: #6E759F;
                --row-bg: rgba(34, 51, 84, 0.04);
                --shadow: 0 18px 48px rgba(34, 51, 84, 0.14);
                --glow-primary: rgba(140, 124, 240, 0.16);
                --glow-info: rgba(51, 194, 255, 0.12);
              }
            }
            *, *::before, *::after { box-sizing: border-box; }
            html {
              -webkit-text-size-adjust: 100%;
              min-height: 100%;
              background-color: var(--bg);
              background-image:
                radial-gradient(60% 50% at 15% 0%, var(--glow-primary), transparent 70%),
                radial-gradient(50% 45% at 90% 100%, var(--glow-info), transparent 70%);
            }
            body {
              margin: 0;
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 16px 0;
              font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
              font-size: 15px;
              line-height: 1.5;
              color: var(--text);
            }
            .shell {
              width: calc(100% - 32px);
              display: grid;
              grid-template-columns: minmax(0, 1fr);
              gap: 16px;
            }
            .pane {
              min-width: 0;
              padding: 20px;
              background: var(--card);
              border: 1px solid var(--border);
              border-radius: 16px;
              box-shadow: var(--shadow);
            }
            .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
            .brand svg { width: 32px; height: 32px; flex: none; }
            .brand span { font-weight: 700; font-size: 16px; letter-spacing: 0.01em; color: var(--heading); }
            .connection { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; margin-bottom: 16px; max-width: 100%; }
            .chip {
              display: inline-flex;
              align-items: center;
              gap: 8px;
              min-width: 0;
              max-width: 100%;
              padding: 6px 12px 6px 6px;
              background: var(--row-bg);
              border: 1px solid var(--border);
              border-radius: 999px;
              font-weight: 600;
              color: var(--heading);
            }
            .chip .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .avatar {
              flex: none;
              width: 28px;
              height: 28px;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              border-radius: 50%;
              background: linear-gradient(135deg, #8C7CF0, #33C2FF);
              color: #070C27;
              font-size: 14px;
              font-weight: 700;
            }
            .chip svg { width: 28px; height: 28px; flex: none; }
            .link { display: inline-flex; align-items: center; gap: 6px; margin-left: 14px; color: var(--text-secondary); }
            .link .dots { height: 14px; border-left: 2px dotted var(--text-secondary); opacity: 0.7; }
            .link svg { width: 16px; height: 16px; color: var(--primary-text); }
            h1 { margin: 0 0 12px; font-size: 22px; line-height: 1.3; font-weight: 700; color: var(--heading); overflow-wrap: anywhere; }
            h1 .client { font-size: 0.82em; color: var(--primary-text); }
            .meta { margin: 0 0 8px; font-size: 14px; color: var(--text-secondary); overflow-wrap: anywhere; }
            .meta strong { color: var(--text); font-weight: 600; }
            .meta code {
              display: block;
              margin-top: 2px;
              padding: 6px 10px;
              font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
              font-size: 13px;
              color: var(--text);
              background: var(--row-bg);
              border: 1px solid var(--border);
              border-radius: 8px;
              overflow-wrap: anywhere;
            }
            .trust { margin: 16px 0 0; font-size: 13px; color: var(--text-secondary); }
            .trust strong { display: block; color: var(--text); font-weight: 600; }
            .lead { margin: 0 0 12px; font-size: 14px; color: var(--text-secondary); }
            ul.scopes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
            .scope {
              display: flex;
              flex-wrap: nowrap;
              align-items: flex-start;
              gap: 12px;
              min-width: 0;
              padding: 12px;
              background: var(--row-bg);
              border: 1px solid var(--border);
              border-radius: 12px;
            }
            .scope .icon {
              flex: none;
              width: 36px;
              height: 36px;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              border-radius: 10px;
              color: var(--risk);
              background: color-mix(in srgb, var(--risk) 14%, transparent);
            }
            .scope .icon svg { width: 20px; height: 20px; }
            .scope .text { flex: 1 1 0; min-width: 0; }
            .scope .label { display: block; font-weight: 600; color: var(--heading); overflow-wrap: anywhere; }
            .scope .desc { display: block; font-size: 13px; color: var(--text-secondary); overflow-wrap: anywhere; }
            .pill {
              flex: none;
              padding: 2px 10px;
              border-radius: 999px;
              font-size: 12px;
              font-weight: 600;
              color: var(--risk);
              border: 1px solid color-mix(in srgb, var(--risk) 45%, transparent);
              background: color-mix(in srgb, var(--risk) 12%, transparent);
            }
            .risk-read { --risk: var(--info); }
            .risk-write { --risk: var(--warning); }
            .risk-delete { --risk: var(--error); }
            .risk-unknown { --risk: var(--neutral); }
            form { margin: 0; }
            .actions {
              position: sticky;
              bottom: 0;
              z-index: 1;
              display: flex;
              flex-direction: row-reverse;
              gap: 12px;
              margin: 16px -20px -20px;
              padding: 12px 20px calc(12px + env(safe-area-inset-bottom));
              background: var(--card);
              border-top: 1px solid var(--border);
              border-radius: 0 0 16px 16px;
            }
            .btn {
              flex: 1 1 0;
              appearance: none;
              padding: 12px 20px;
              border-radius: 10px;
              font: inherit;
              font-weight: 600;
              cursor: pointer;
              border: 1px solid transparent;
              transition: filter 0.15s ease, background-color 0.15s ease;
            }
            .btn-primary { color: #FFFFFF; background: linear-gradient(135deg, #8C7CF0, #6A5AE0); }
            .btn-primary:hover { filter: brightness(1.1); }
            .btn-secondary { color: var(--text); background: transparent; border-color: var(--border); }
            .btn-secondary:hover { background: var(--row-bg); }
            .btn:focus-visible { outline: 3px solid var(--info); outline-offset: 2px; }
            @media (min-width: 640px) {
              .shell { width: calc(100% - 48px); max-width: 720px; gap: 20px; }
              .pane { padding: 28px; }
              .actions { margin: 20px -28px -28px; padding: 16px 28px calc(16px + env(safe-area-inset-bottom)); }
              ul.scopes.scopes-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            }
            @media (min-width: 960px) {
              body { padding: 32px 0; }
              .shell { width: calc(100% - 64px); max-width: 1160px; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: 40px; align-items: start; }
              .intro { position: sticky; top: 32px; }
              .actions { position: static; justify-content: flex-start; margin: 24px 0 0; padding: 20px 0 0; background: transparent; border-radius: 0; }
              .btn { flex: 0 0 auto; min-width: 160px; }
            }
            </style>
            </head>
            <body>
            <main class="shell">
            <section class="pane intro">
            <div class="brand">{{ShieldIcon}}<span>Defender Portal</span></div>
            <div class="connection" aria-hidden="true">
            <span class="chip" title="{{encodedClient}}"><span class="avatar">{{avatar}}</span><span class="name">{{encodedClient}}</span></span>
            <span class="link"><span class="dots"></span>{{LockIcon}}<span class="dots"></span></span>
            <span class="chip chip-portal" title="Defender Portal">{{ShieldIcon}}<span class="name">Defender Portal</span></span>
            </div>
            <h1>Allow <span class="client">{{encodedClient}}</span> to access your Portal?</h1>
            {{clientIdLine}}
            {{signedIn}}
            <p class="trust"><strong>Only approve clients you trust.</strong>Allow grants the access listed here. Deny cancels the request.</p>
            </section>
            <form class="pane request" method="post" action="{{encodedAction}}">
            {{hiddenInputs}}
            <p class="lead">This client is requesting permission to:</p>
            <ul class="{{scopeListClass}}">{{scopeItems}}</ul>
            <div class="actions">
            <button class="btn btn-primary" type="submit" name="consent" value="approve">Allow</button>
            <button class="btn btn-secondary" type="submit" name="consent" value="deny">Deny</button>
            </div>
            </form>
            </main>
            </body>
            </html>
            """;
    }

    private static string RenderScope(PortalOAuthScopeDescription scope)
    {
        var riskClass = scope.Risk.ToString().ToLowerInvariant();
        var riskLabel = scope.Risk == PortalOAuthScopeRisk.Unknown ? "Custom" : scope.Risk.ToString();
        return $$"""<li class="scope risk-{{riskClass}}"><span class="icon" aria-hidden="true">{{IconFor(scope.Area)}}</span><span class="text"><span class="label">{{Encode(scope.Label)}}</span><span class="desc">{{Encode(scope.Description)}}</span></span><span class="pill">{{riskLabel}}</span></li>""";
    }

    private static string IconFor(PortalOAuthScopeArea area) => area switch
    {
        PortalOAuthScopeArea.Calendar => StrokeIcon("<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M16 3v4M8 3v4M3 10h18\"/>"),
        PortalOAuthScopeArea.Budget => StrokeIcon("<path d=\"M3 7a2 2 0 0 1 2-2h13v4\"/><path d=\"M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z\"/><circle cx=\"16.5\" cy=\"14.5\" r=\"1\"/>"),
        PortalOAuthScopeArea.Travel => StrokeIcon("<path d=\"M21 15.5 13.5 11V5a1.5 1.5 0 0 0-3 0v6L3 15.5V18l7.5-2v3L9 20.5V22l3-.8 3 .8v-1.5L13.5 19v-3L21 18z\"/>"),
        PortalOAuthScopeArea.Garage => StrokeIcon("<path d=\"M5 16V11l2-5h10l2 5v5\"/><path d=\"M3 16h18v3H3z\"/><circle cx=\"7.5\" cy=\"13.5\" r=\"1\"/><circle cx=\"16.5\" cy=\"13.5\" r=\"1\"/>"),
        PortalOAuthScopeArea.Portal => StrokeIcon("<path d=\"M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>"),
        _ => StrokeIcon("<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 8v4M12 16h.01\"/>"),
    };

    private static string StrokeIcon(string content) =>
        $"""<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{content}</svg>""";

    private const string ShieldIcon =
        """<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8C7CF0"/><stop offset="1" stop-color="#33C2FF"/></linearGradient></defs><path d="M16 2 4 6.5v8.2c0 7.2 4.9 13.1 12 15.3 7.1-2.2 12-8.1 12-15.3V6.5z" fill="url(#g)"/><path d="m11 16 3.5 3.5L21.5 12" fill="none" stroke="#070C27" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>""";

    private const string LockIcon =
        """<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>""";

    private static string Encode(string value) => HtmlEncoder.Default.Encode(value);
}
