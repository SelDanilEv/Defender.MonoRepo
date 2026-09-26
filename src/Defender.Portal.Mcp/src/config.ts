import { isIP } from "node:net";

export interface McpConfig {
  port: number;
  bindHost: string;
  portalBaseUrl: string;
  portalIssuer: string;
  publicUrl: string;
  mcpAudience: string;
  allowedOrigins: Set<string>;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): McpConfig {
  const allowInsecureLocal = environment.MCP_ALLOW_INSECURE_LOCAL === "true";
  const portalBaseUrl = requireHttpsOrigin(
    environment.PORTAL_BASE_URL ?? "https://portal.coded-by-danil.dev",
    allowInsecureLocal,
  );
  const portalIssuer = requireHttpsIssuer(
    environment.PORTAL_OAUTH_ISSUER ?? portalBaseUrl,
    allowInsecureLocal,
  );
  const allowedOrigins = (environment.MCP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    port: Number.parseInt(environment.PORT ?? "3000", 10),
    bindHost: allowInsecureLocal ? "127.0.0.1" : "0.0.0.0",
    portalBaseUrl,
    portalIssuer,
    publicUrl: requireHttpsOrigin(
      environment.MCP_PUBLIC_URL ?? "https://mcp.coded-by-danil.dev",
      allowInsecureLocal,
    ),
    mcpAudience: environment.MCP_AUDIENCE ?? "defender-mcp",
    allowedOrigins: new Set(allowedOrigins),
  };
}

function requireHttpsOrigin(value: string, allowInsecureLocal: boolean): string {
  const url = new URL(value);
  validateProtocol(url, allowInsecureLocal);
  return url.origin;
}

function requireHttpsIssuer(value: string, allowInsecureLocal: boolean): string {
  const url = new URL(value);
  validateProtocol(url, allowInsecureLocal);
  return url.href;
}

function validateProtocol(url: URL, allowInsecureLocal: boolean): void {
  if (url.protocol === "https:") return;
  if (url.protocol === "http:" && allowInsecureLocal && isLoopback(url.hostname)) return;
  if (url.protocol === "http:" && allowInsecureLocal) {
    throw new Error("Local MCP mode requires loopback HTTP URLs.");
  }

  throw new Error("MCP public dependencies must use HTTPS.");
}

function isLoopback(hostname: string): boolean {
  const normalizedHostname = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return normalizedHostname === "localhost"
    || normalizedHostname === "::1"
    || (isIP(normalizedHostname) === 4 && normalizedHostname.startsWith("127."));
}
