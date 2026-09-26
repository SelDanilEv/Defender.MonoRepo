import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "./config.js";

test("loadConfig_WhenIssuerHasNoTrailingSlash_NormalizesItForJwtValidation", () => {
  const config = loadConfig({
    PORTAL_BASE_URL: "https://portal.coded-by-danil.dev",
    PORTAL_OAUTH_ISSUER: "https://portal.coded-by-danil.dev",
    MCP_PUBLIC_URL: "https://mcp.coded-by-danil.dev",
  });

  assert.equal(config.portalIssuer, "https://portal.coded-by-danil.dev/");
});

test("loadConfig_WhenLocalHttpOptInIsMissing_RejectsLoopbackHttpUrls", () => {
  assert.throws(() => loadConfig({
    PORTAL_BASE_URL: "http://localhost:47053",
    PORTAL_OAUTH_ISSUER: "http://localhost:47053",
    MCP_PUBLIC_URL: "http://localhost:47056",
  }), /MCP public dependencies must use HTTPS/);
});

test("loadConfig_WhenLocalHttpOptInIsEnabled_AllowsLoopbackAndBindsToLoopback", () => {
  const config = loadConfig({
    MCP_ALLOW_INSECURE_LOCAL: "true",
    PORTAL_BASE_URL: "http://localhost:47053",
    PORTAL_OAUTH_ISSUER: "http://127.0.0.1:47053",
    MCP_PUBLIC_URL: "http://[::1]:47056",
  });

  assert.equal(config.portalBaseUrl, "http://localhost:47053");
  assert.equal(config.portalIssuer, "http://127.0.0.1:47053/");
  assert.equal(config.publicUrl, "http://[::1]:47056");
  assert.equal(config.bindHost, "127.0.0.1");
});

test("loadConfig_WhenLocalHttpOptInUsesRemotePortal_RejectsThePortalUrl", () => {
  assert.throws(() => loadConfig({
    MCP_ALLOW_INSECURE_LOCAL: "true",
    PORTAL_BASE_URL: "http://portal.example.com",
    PORTAL_OAUTH_ISSUER: "http://portal.example.com",
    MCP_PUBLIC_URL: "http://localhost:47056",
  }), /Local MCP mode requires loopback HTTP URLs/);
});

test("loadConfig_WhenLocalHttpOptInUsesRemoteMcpUrl_RejectsTheMcpUrl", () => {
  assert.throws(() => loadConfig({
    MCP_ALLOW_INSECURE_LOCAL: "true",
    PORTAL_BASE_URL: "http://localhost:47053",
    PORTAL_OAUTH_ISSUER: "http://localhost:47053",
    MCP_PUBLIC_URL: "http://0.0.0.0:47056",
  }), /Local MCP mode requires loopback HTTP URLs/);
});
