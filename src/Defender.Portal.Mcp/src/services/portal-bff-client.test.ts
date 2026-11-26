import assert from "node:assert/strict";
import test from "node:test";
import { PortalBffClient } from "./portal-bff-client.js";
import { executePortalTool } from "../tool-results.js";

interface ToolResult {
  content?: Array<{ type: string; text: string }>;
  isError?: boolean;
  structuredContent?: unknown;
}

async function invokePortalRequest(response: Response): Promise<ToolResult> {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response;

  try {
    const client = new PortalBffClient("https://portal.test");
    return await executePortalTool(() => client.request(
      "/api/travelcalendar/events/test/itinerary",
      { method: "GET", headers: { "x-request-secret": "header-secret" } },
      "bff-token-secret",
    )) as ToolResult;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function errorPayload(result: ToolResult): Record<string, unknown> | undefined {
  const text = result.content?.[0]?.text;
  if (result.isError !== true || text === undefined) return undefined;

  try {
    const payload: unknown = JSON.parse(text);
    return payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? payload as Record<string, unknown>
      : undefined;
  } catch {
    return undefined;
  }
}

test("portalBffRequest_WhenVersionConflicts_ReturnsAllowlistedProblemJsonWithCurrentVersion", async () => {
  const result = await invokePortalRequest(new Response(JSON.stringify({
    type: "about:blank",
    title: "Conflict",
    status: 200,
    detail: "The itinerary has changed.",
    instance: "/api/travelcalendar/events/test/itinerary",
    code: "TRAVEL_ITINERARY_VERSION_CONFLICT",
    currentVersion: 17,
    traceId: "raw-body-secret",
  }), { status: 409, headers: { "content-type": "application/problem+json", "x-upstream-secret": "header-secret" } }));

  assert.equal(result.isError, true);
  assert.deepEqual(errorPayload(result), {
    status: 409,
    code: "TRAVEL_ITINERARY_VERSION_CONFLICT",
    detail: "The itinerary has changed.",
    currentVersion: 17,
  });
  assert.doesNotMatch(result.content?.[0]?.text ?? "", /raw-body-secret|header-secret|bff-token-secret/);
  assert.equal(result.structuredContent, undefined);
});

test("portalBffRequest_WhenStopHasLegs_ReturnsStableProblemCode", async () => {
  const result = await invokePortalRequest(new Response(JSON.stringify({
    status: 409,
    code: "STOP_HAS_LEGS",
    detail: "Remove or move attached legs first.",
  }), { status: 409, headers: { "content-type": "application/problem+json" } }));

  assert.deepEqual(errorPayload(result), {
    status: 409,
    code: "STOP_HAS_LEGS",
    detail: "Remove or move attached legs first.",
  });
});

for (const { status, code } of [
  { status: 403, code: "FORBIDDEN" },
  { status: 404, code: "NOT_FOUND" },
  { status: 422, code: "TRAVEL_ITINERARY_INVALID" },
  { status: 502, code: "TRAVEL_GEO_PROVIDER_FAILURE" },
]) {
  test(`portalBffRequest_WhenUpstreamReturns${status}_PreservesProblemFields`, async () => {
    const detail = `Upstream problem ${status}.`;
    const result = await invokePortalRequest(new Response(JSON.stringify({ status: 200, code, detail }), {
      status,
      headers: { "content-type": "application/problem+json" },
    }));

    assert.deepEqual(errorPayload(result), { status, code, detail });
  });
}

for (const { name, body, contentType } of [
  { name: "MalformedJson", body: "{\"detail\":", contentType: "application/problem+json" },
  { name: "Html", body: "<html>raw-html-secret</html>", contentType: "text/html" },
  { name: "EmptyBody", body: "", contentType: "application/problem+json" },
]) {
  test(`portalBffRequest_When${name}_UsesSafeStatusFallback`, async () => {
    const result = await invokePortalRequest(new Response(body, { status: 502, headers: { "content-type": contentType } }));

    assert.equal(result.isError, true);
    assert.deepEqual(errorPayload(result), {
      status: 502,
      detail: "Portal BFF returned HTTP 502.",
    });
    assert.doesNotMatch(result.content?.[0]?.text ?? "", /raw-html-secret/);
  });
}

test("portalBffRequest_WhenProblemFieldsFailValidation_DropsOnlyInvalidFields", async () => {
  const result = await invokePortalRequest(new Response(JSON.stringify({
    code: "invalid code",
    detail: " ",
    currentVersion: -1,
  }), { status: 422, headers: { "content-type": "application/problem+json" } }));

  assert.deepEqual(errorPayload(result), {
    status: 422,
    detail: "Portal BFF returned HTTP 422.",
  });
});

test("portalBffRequest_WhenProblemDetailExceedsLimit_UsesSafeFallback", async () => {
  const detail = "x".repeat(2048);
  const result = await invokePortalRequest(new Response(JSON.stringify({ code: "UPSTREAM_ERROR", detail }), {
    status: 502,
    headers: { "content-type": "application/problem+json" },
  }));

  assert.deepEqual(errorPayload(result), {
    status: 502,
    code: "UPSTREAM_ERROR",
    detail: "Portal BFF returned HTTP 502.",
  });
  assert.ok((result.content?.[0]?.text.length ?? 0) < 256);
});

test("portalBffRequest_WhenProblemBodyExceedsLimit_CancelsBodyAndUsesFallback", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(JSON.stringify({ code: "UPSTREAM_ERROR", detail: "safe" }) + "x".repeat(64 * 1024)));
    },
    cancel() {
      cancelled = true;
    },
  });
  const result = await invokePortalRequest(new Response(stream, {
    status: 502,
    headers: { "content-type": "application/problem+json" },
  }));

  assert.deepEqual(errorPayload(result), {
    status: 502,
    detail: "Portal BFF returned HTTP 502.",
  });
  assert.equal(cancelled, true);
});

test("portalBffRequest_WhenUpstreamSucceeds_KeepsMcpSuccessShape", async () => {
  const payload = { result: "ok", version: 3 };
  const result = await invokePortalRequest(new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
  }));

  assert.deepEqual(result, {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    structuredContent: { data: payload },
  });
});

test("request_WhenPortalReturnsNoContent_ResolvesWithoutParsingBody", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 204 });

  try {
    const client = new PortalBffClient("https://portal.test");
    const result = await client.request("/api/my-garage/vehicles/x/history/y", { method: "DELETE" }, "bff-token");
    assert.equal(result, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
