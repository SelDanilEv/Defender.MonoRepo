import assert from "node:assert/strict";
import test from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { registerPortalTools } from "./portal-tools.js";
import type { PortalBffClient } from "../services/portal-bff-client.js";

const eventId = "00000000-0000-0000-0000-000000000001";
const stopId = "00000000-0000-0000-0000-000000000002";
const nextStopId = "00000000-0000-0000-0000-000000000003";
const legId = "00000000-0000-0000-0000-000000000004";
const placeId = "00000000-0000-0000-0000-000000000005";
const itineraryBase = `/api/travelcalendar/events/${eventId}/itinerary`;

const travelToolNames = [
  "defender_portal_travel_itinerary_get",
  "defender_portal_travel_itinerary_replace",
  "defender_portal_travel_itinerary_validate",
  "defender_portal_travel_stop_upsert",
  "defender_portal_travel_stop_remove",
  "defender_portal_travel_leg_upsert",
  "defender_portal_travel_leg_remove",
  "defender_portal_travel_leg_route",
  "defender_portal_travel_place_upsert",
  "defender_portal_travel_place_remove",
  "defender_portal_travel_geo_search",
  "defender_portal_travel_route_preview",
] as const;

interface BffCall {
  path: string;
  init: RequestInit;
  accessToken: string;
}

interface ToolResult {
  content?: Array<{ type: string; text: string }>;
  isError?: boolean;
}

interface ToolConfig {
  title?: string;
  description?: string;
  inputSchema?: Record<string, z.ZodType>;
  annotations?: Record<string, boolean>;
}

type ToolHandler = (input: Record<string, unknown>) => Promise<unknown>;

interface ToolRegistration {
  config: ToolConfig;
  handler: ToolHandler;
}

interface PromptRegistration {
  config: Record<string, unknown>;
  handler: () => unknown;
}

function createHarness(scopes: readonly string[] = [
  "mcp:portal:read",
  "mcp:travel:write",
  "mcp:travel:delete",
]) {
  const calls: BffCall[] = [];
  const tools = new Map<string, ToolRegistration>();
  const prompts = new Map<string, PromptRegistration>();
  const bff = {
    get: async (path: string, accessToken: string) => {
      calls.push({ path, init: { method: "GET" }, accessToken });
      return { path };
    },
    request: async (path: string, init: RequestInit, accessToken: string) => {
      calls.push({ path, init, accessToken });
      return { path };
    },
  } as unknown as PortalBffClient;
  const server = {
    registerTool: (name: string, config: unknown, handler: unknown) => {
      tools.set(name, { config: config as ToolConfig, handler: handler as ToolHandler });
    },
    registerPrompt: (name: string, config: unknown, handler: unknown) => {
      prompts.set(name, { config: config as Record<string, unknown>, handler: handler as () => unknown });
    },
  } as unknown as McpServer;

  registerPortalTools(server, {
    bff,
    bffToken: "test-bff-token",
    scopes: new Set(scopes),
  });

  return { calls, tools, prompts };
}

function getTool(harness: ReturnType<typeof createHarness>, name: string): ToolRegistration {
  const registration = harness.tools.get(name);
  assert.ok(registration, `${name} should be registered`);
  return registration;
}

async function invokeTool(
  harness: ReturnType<typeof createHarness>,
  name: string,
  input: Record<string, unknown> = {},
): Promise<ToolResult> {
  return await getTool(harness, name).handler(input) as ToolResult;
}

function parseInput(harness: ReturnType<typeof createHarness>, name: string, input: unknown) {
  const shape = getTool(harness, name).config.inputSchema;
  assert.ok(shape, `${name} should have an input schema`);
  return z.object(shape).safeParse(input);
}

function point(lat = 52.2297, lng = 21.0122) {
  return { lat, lng };
}

function stop(overrides: Record<string, unknown> = {}) {
  return {
    id: stopId,
    order: 0,
    name: "Warsaw",
    kind: "City",
    location: point(),
    address: "Warsaw, Poland",
    timeZoneId: "Europe/Warsaw",
    arriveAt: null,
    departAt: "2026-12-10T05:00:00+01:00",
    notes: null,
    hotelRef: null,
    ...overrides,
  };
}

function leg(overrides: Record<string, unknown> = {}) {
  return {
    id: legId,
    fromStopId: stopId,
    toStopId: nextStopId,
    mode: "Train",
    departAt: "2026-12-10T06:00:00+01:00",
    arriveAt: "2026-12-10T08:00:00+01:00",
    carrier: "PKP",
    number: "IC 100",
    bookingRef: null,
    bookingUrl: "https://example.com/booking",
    costAmount: 125.5,
    currencyCode: "PLN",
    distanceMeters: null,
    durationSeconds: 7200,
    geometry: null,
    routeSource: null,
    status: "Planned",
    notes: null,
    ...overrides,
  };
}

function place(overrides: Record<string, unknown> = {}) {
  return {
    id: placeId,
    name: "Old Town",
    location: point(52.25, 21.0),
    category: "Sightseeing",
    nearStopId: stopId,
    plannedStart: "2026-12-10T10:00:00+01:00",
    plannedDurationMinutes: 90,
    isMustVisit: true,
    isVisited: false,
    url: "https://example.com/place",
    notes: null,
    ...overrides,
  };
}

const validReplace = {
  expectedVersion: 0,
  defaultTimeZoneId: "Europe/Warsaw",
  stops: [stop(), stop({ id: nextStopId, order: 1, name: "Kutaisi", timeZoneId: "Asia/Tbilisi" })],
  legs: [leg()],
  places: [place()],
};

test("travelTools_WhenRegistered_ExposeTheFrozenToolNamesAndPrompt", () => {
  const harness = createHarness();
  const names = [...harness.tools.keys()].filter((name) => name.startsWith("defender_portal_travel_"));

  assert.deepEqual(names, travelToolNames);
  assert.deepEqual([...harness.prompts.keys()], ["travel_plan_guide"]);
});

test("travelTools_WhenRegistered_UseContractAnnotations", () => {
  const harness = createHarness();
  const readOnly = new Set<string>([
    travelToolNames[0],
    travelToolNames[2],
    travelToolNames[10],
    travelToolNames[11],
  ]);
  const destructive = new Set<string>([
    travelToolNames[1],
    travelToolNames[4],
    travelToolNames[6],
    travelToolNames[9],
  ]);

  for (const name of travelToolNames) {
    const annotations = getTool(harness, name).config.annotations;
    assert.ok(annotations, `${name} should have annotations`);
    assert.equal(annotations.readOnlyHint, readOnly.has(name), name);
    assert.equal(annotations.destructiveHint, destructive.has(name), name);
    assert.equal(annotations.idempotentHint, readOnly.has(name), name);
  }
});

test("travelTools_WhenOAuthScopeIsMissing_RejectEachToolBeforeCallingPortal", async () => {
  const requiredScopes = [
    "mcp:portal:read", "mcp:travel:write", "mcp:portal:read", "mcp:travel:write",
    "mcp:travel:delete", "mcp:travel:write", "mcp:travel:delete", "mcp:travel:write",
    "mcp:travel:write", "mcp:travel:delete", "mcp:portal:read", "mcp:portal:read",
  ];

  for (const [index, name] of travelToolNames.entries()) {
    const harness = createHarness([]);
    const result = await invokeTool(harness, name);

    assert.equal(result.isError, true, name);
    assert.match(result.content?.[0]?.text ?? "", new RegExp(requiredScopes[index]!.replaceAll(":", "\\:")), name);
    assert.equal(harness.calls.length, 0, name);
  }
});

test("travelTools_WhenInputsMatchContract_AllSchemasAcceptRepresentativeValues", () => {
  const harness = createHarness();
  const inputs: Record<(typeof travelToolNames)[number], Record<string, unknown>> = {
    defender_portal_travel_itinerary_get: { eventId },
    defender_portal_travel_itinerary_replace: { eventId, ...validReplace },
    defender_portal_travel_itinerary_validate: {
      eventId,
      stops: validReplace.stops,
      legs: validReplace.legs,
      places: validReplace.places,
    },
    defender_portal_travel_stop_upsert: { eventId, expectedVersion: 4, stop: stop({ id: null }) },
    defender_portal_travel_stop_remove: { eventId, stopId, expectedVersion: 4, cascade: true, confirm: true },
    defender_portal_travel_leg_upsert: { eventId, expectedVersion: 4, leg: leg() },
    defender_portal_travel_leg_remove: { eventId, legId, expectedVersion: 4, confirm: true },
    defender_portal_travel_leg_route: { eventId, legId, expectedVersion: 4 },
    defender_portal_travel_place_upsert: { eventId, expectedVersion: 4, place: place() },
    defender_portal_travel_place_remove: { eventId, placeId, expectedVersion: 4, confirm: true },
    defender_portal_travel_geo_search: { query: "Kutaisi", near: point(42.2679, 42.695), limit: 5, lang: "en" },
    defender_portal_travel_route_preview: {
      mode: "Taxi",
      points: [point(), point(42.2679, 42.695)],
      departAt: "2026-12-10T05:00:00+01:00",
    },
  };

  for (const name of travelToolNames) {
    assert.equal(parseInput(harness, name, inputs[name]).success, true, name);
  }
});

test("travelTools_WhenEnumsTimesUrlsOrCoordinatesBreakContract_RejectInputs", () => {
  const harness = createHarness();
  const validStop = stop();
  const validLeg = leg();
  const validPlace = place();

  assert.equal(parseInput(harness, travelToolNames[3], {
    eventId, expectedVersion: 0, stop: { ...validStop, kind: "AirportHotel" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[3], {
    eventId, expectedVersion: 0, stop: { ...validStop, departAt: "2026-12-10T05:00:00" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[5], {
    eventId, expectedVersion: 0, leg: { ...validLeg, mode: "Teleport" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[5], {
    eventId, expectedVersion: 0, leg: { ...validLeg, bookingUrl: "ftp://example.com/booking" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[8], {
    eventId, expectedVersion: 0, place: { ...validPlace, url: "javascript:alert(1)" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[3], {
    eventId, expectedVersion: 0, stop: { ...validStop, timeZoneId: "Mars/Phobos" },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[5], {
    eventId, expectedVersion: 0, leg: { ...validLeg, costAmount: 50, currencyCode: null },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[3], {
    eventId, expectedVersion: 0, stop: { ...validStop, location: point(91, 0) },
  }).success, false);
  assert.equal(parseInput(harness, travelToolNames[10], { query: "A" }).success, false);
  assert.equal(parseInput(harness, travelToolNames[10], { query: "Kutaisi", limit: 11 }).success, false);
  assert.equal(parseInput(harness, travelToolNames[11], { mode: "Taxi", points: [point()] }).success, false);
  assert.equal(parseInput(harness, travelToolNames[11], {
    mode: "Taxi", points: Array.from({ length: 26 }, () => point()),
  }).success, false);
});

test("travelItineraryGet_WhenAuthorized_ReadsPortalItineraryRoute", async () => {
  const harness = createHarness();
  const result = await invokeTool(harness, travelToolNames[0], { eventId });

  assert.equal(result.isError, undefined);
  assert.deepEqual(harness.calls, [{
    path: itineraryBase,
    init: { method: "GET" },
    accessToken: "test-bff-token",
  }]);
});

test("travelItineraryReplace_WhenAuthorized_ForwardsExpectedVersionAndFullItinerary", async () => {
  const harness = createHarness();
  const input = { eventId, ...validReplace, expectedVersion: 14 };

  await invokeTool(harness, travelToolNames[1], input);

  assert.equal(harness.calls[0]?.path, itineraryBase);
  assert.equal(harness.calls[0]?.init.method, "PUT");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({
    expectedVersion: 14,
    defaultTimeZoneId: validReplace.defaultTimeZoneId,
    stops: validReplace.stops,
    legs: validReplace.legs,
    places: validReplace.places,
  }));
});

test("travelItineraryValidate_WhenAuthorized_PostsDraftWithoutVersion", async () => {
  const harness = createHarness();
  const input = {
    eventId,
    stops: validReplace.stops,
    legs: validReplace.legs,
    places: validReplace.places,
  };

  await invokeTool(harness, travelToolNames[2], input);

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/validate`);
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({
    stops: input.stops,
    legs: input.legs,
    places: input.places,
  }));
});

test("travelStopUpsert_WhenIdIsAbsent_CreatesStopAndForwardsVersion", async () => {
  const harness = createHarness();
  const inputStop = stop({ id: null });

  await invokeTool(harness, travelToolNames[3], { eventId, expectedVersion: 9, stop: inputStop });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/stops`);
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 9, stop: inputStop }));
});

test("travelStopUpsert_WhenIdIsPresent_UpdatesStopAtExactRoute", async () => {
  const harness = createHarness();
  const inputStop = stop();

  await invokeTool(harness, travelToolNames[3], { eventId, expectedVersion: 10, stop: inputStop });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/stops/${stopId}`);
  assert.equal(harness.calls[0]?.init.method, "PUT");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 10, stop: inputStop }));
});

test("travelLegUpsert_WhenIdIsAbsent_CreatesLegAndForwardsVersion", async () => {
  const harness = createHarness();
  const inputLeg = leg({ id: null });

  await invokeTool(harness, travelToolNames[5], { eventId, expectedVersion: 11, leg: inputLeg });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/legs`);
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 11, leg: inputLeg }));
});

test("travelLegUpsert_WhenIdIsPresent_UpdatesLegAtExactRoute", async () => {
  const harness = createHarness();
  const inputLeg = leg();

  await invokeTool(harness, travelToolNames[5], { eventId, expectedVersion: 12, leg: inputLeg });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/legs/${legId}`);
  assert.equal(harness.calls[0]?.init.method, "PUT");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 12, leg: inputLeg }));
});

test("travelLegRoute_WhenAuthorized_PostsExpectedVersion", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[7], { eventId, legId, expectedVersion: 13 });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/legs/${legId}/route`);
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 13 }));
});

test("travelPlaceUpsert_WhenIdIsAbsent_CreatesPlaceAndForwardsVersion", async () => {
  const harness = createHarness();
  const inputPlace = place({ id: null });

  await invokeTool(harness, travelToolNames[8], { eventId, expectedVersion: 15, place: inputPlace });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/places`);
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 15, place: inputPlace }));
});

test("travelPlaceUpsert_WhenIdIsPresent_UpdatesPlaceAtExactRoute", async () => {
  const harness = createHarness();
  const inputPlace = place();

  await invokeTool(harness, travelToolNames[8], { eventId, expectedVersion: 16, place: inputPlace });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/places/${placeId}`);
  assert.equal(harness.calls[0]?.init.method, "PUT");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 16, place: inputPlace }));
});

test("travelRemoveTools_WhenConfirmationIsFalse_RejectWithoutCallingPortal", async () => {
  const harness = createHarness();
  const inputs = [
    [travelToolNames[4], { eventId, stopId, expectedVersion: 3, confirm: false }],
    [travelToolNames[6], { eventId, legId, expectedVersion: 3, confirm: false }],
    [travelToolNames[9], { eventId, placeId, expectedVersion: 3, confirm: false }],
  ] as const;

  for (const [name, input] of inputs) {
    const result = await invokeTool(harness, name, input);

    assert.equal(result.isError, true, name);
    assert.match(result.content?.[0]?.text ?? "", /confirm=true/, name);
    assert.equal(harness.calls.length, 0, name);
  }
});

test("travelStopRemove_WhenConfirmed_DeletesWithCascadeAndExpectedVersion", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[4], {
    eventId, stopId, expectedVersion: 17, cascade: true, confirm: true,
  });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/stops/${stopId}?cascade=true`);
  assert.equal(harness.calls[0]?.init.method, "DELETE");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 17 }));
});

test("travelStopRemove_WhenCascadeIsOmitted_UsesFalseDefault", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[4], { eventId, stopId, expectedVersion: 17, confirm: true });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/stops/${stopId}?cascade=false`);
});

test("travelLegRemove_WhenConfirmed_DeletesWithExpectedVersion", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[6], { eventId, legId, expectedVersion: 18, confirm: true });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/legs/${legId}`);
  assert.equal(harness.calls[0]?.init.method, "DELETE");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 18 }));
});

test("travelPlaceRemove_WhenConfirmed_DeletesWithExpectedVersion", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[9], { eventId, placeId, expectedVersion: 19, confirm: true });

  assert.equal(harness.calls[0]?.path, `${itineraryBase}/places/${placeId}`);
  assert.equal(harness.calls[0]?.init.method, "DELETE");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify({ expectedVersion: 19 }));
});

test("travelGeoSearch_WhenNearPointIsProvided_EncodesSearchAndMapsLngToPortalLon", async () => {
  const harness = createHarness();

  await invokeTool(harness, travelToolNames[10], {
    query: "Kutaisi & Tbilisi",
    near: point(42.2679, 42.695),
    limit: 5,
    lang: "en",
  });

  assert.equal(
    harness.calls[0]?.path,
    "/api/travelcalendar/geo/search?q=Kutaisi+%26+Tbilisi&lat=42.2679&lon=42.695&limit=5&lang=en",
  );
  assert.equal(harness.calls[0]?.init.method, "GET");
});

test("travelRoutePreview_WhenAuthorized_PreservesModeCoordinatesAndOffset", async () => {
  const harness = createHarness();
  const input = {
    mode: "Flight",
    points: [point(52.1657, 20.9671), point(42.1767, 42.4826)],
    departAt: "2026-12-10T07:55:00+01:00",
  };

  await invokeTool(harness, travelToolNames[11], input);

  assert.equal(harness.calls[0]?.path, "/api/travelcalendar/geo/route");
  assert.equal(harness.calls[0]?.init.method, "POST");
  assert.equal(harness.calls[0]?.init.body, JSON.stringify(input));
});

test("travelPlanGuide_WhenRegistered_ReturnsContractCreationValidationAndConfirmationSteps", () => {
  const harness = createHarness();
  const prompt = harness.prompts.get("travel_plan_guide");
  assert.ok(prompt, "travel_plan_guide should be registered");
  const result = prompt.handler() as { messages?: Array<{ content?: { text?: string } }> };
  const text = result.messages?.[0]?.content?.text ?? "";

  assert.match(text, /defender_portal_calendar_mutate/);
  assert.match(text, /defender_portal_travel_geo_search/);
  assert.match(text, /defender_portal_travel_itinerary_replace/);
  assert.match(text, /expectedVersion.*0/);
  assert.match(text, /defender_portal_travel_itinerary_validate/);
  assert.match(text, /latest expectedVersion/i);
  assert.match(text, /409/);
  assert.match(text, /defender_portal_travel_leg_route/);
  assert.match(text, /offset/);
  assert.match(text, /confirm: true/);
});
