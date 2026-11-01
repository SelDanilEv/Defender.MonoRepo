import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { PortalMcpScopes } from "../constants.js";
import type { PortalBffClient } from "../services/portal-bff-client.js";
import { errorResult, executePortalTool } from "../tool-results.js";

export interface TravelToolContext {
  bff: PortalBffClient;
  bffToken: string;
  scopes: Set<string>;
}

const stopKinds = ["Home", "Airport", "Station", "Port", "Hotel", "City", "Place", "Other"] as const;
const transportModes = ["Walk", "Bicycle", "Car", "Taxi", "Bus", "Transfer", "Train", "Metro", "Tram", "Flight", "Ferry", "Rideshare", "Other"] as const;
const legStatuses = ["Idea", "Planned", "Booked"] as const;
const routeSources = ["FossgisOsrm", "Transitous", "GreatCircle", "Straight", "Manual"] as const;

const guid = z.guid();
const isoDateTime = z.iso.datetime({ offset: true });
const webUrl = z.httpUrl().max(2000);
const version = z.number().int().min(0);
const nullableText = (maxLength?: number) => {
  const schema = z.string();
  return (maxLength === undefined ? schema : schema.max(maxLength)).nullable().optional();
};

const geoPointSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
}).strict();

const timeZoneIdSchema = z.string().min(1).max(200).refine(isIanaTimeZone, "Use a valid IANA time zone.");

const itineraryStopInputSchema = z.object({
  id: guid.nullable().optional(),
  order: z.number().int().min(0).nullable().optional(),
  name: z.string().min(1).max(200),
  kind: z.enum(stopKinds),
  location: geoPointSchema,
  address: nullableText(300),
  timeZoneId: timeZoneIdSchema.nullable().optional(),
  arriveAt: isoDateTime.nullable().optional(),
  departAt: isoDateTime.nullable().optional(),
  notes: nullableText(4000),
  hotelRef: nullableText(100),
}).strict();

const replaceStopInputSchema = itineraryStopInputSchema.extend({ id: guid }).strict();

const itineraryLegInputSchema = z.object({
  id: guid.nullable().optional(),
  fromStopId: guid,
  toStopId: guid,
  mode: z.enum(transportModes),
  departAt: isoDateTime.nullable().optional(),
  arriveAt: isoDateTime.nullable().optional(),
  carrier: nullableText(100),
  number: nullableText(100),
  bookingRef: nullableText(100),
  bookingUrl: webUrl.nullable().optional(),
  costAmount: z.number().finite().min(0).nullable().optional(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
  distanceMeters: z.number().int().min(0).nullable().optional(),
  durationSeconds: z.number().int().min(0).nullable().optional(),
  geometry: nullableText(),
  routeSource: z.enum(routeSources).nullable().optional(),
  status: z.enum(legStatuses),
  notes: nullableText(4000),
}).strict().refine(
  (input) => input.costAmount == null || input.currencyCode != null,
  "Currency code is required when cost amount is set.",
);

const itineraryPlaceInputSchema = z.object({
  id: guid.nullable().optional(),
  name: z.string().min(1).max(200),
  location: geoPointSchema,
  category: nullableText(),
  nearStopId: guid.nullable().optional(),
  plannedStart: isoDateTime.nullable().optional(),
  plannedDurationMinutes: z.number().int().min(0).nullable().optional(),
  isMustVisit: z.boolean(),
  isVisited: z.boolean(),
  url: webUrl.nullable().optional(),
  notes: nullableText(4000),
}).strict();

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

const destructiveAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
};

export function registerTravelTools(server: McpServer, context: TravelToolContext): void {
  const itineraryInput = {
    eventId: guid.describe("Travel Calendar event identifier."),
  };

  server.registerTool("defender_portal_travel_itinerary_get", {
    title: "Get travel itinerary",
    description: "Read the full itinerary for a Travel Calendar event through the Defender Portal BFF.",
    inputSchema: itineraryInput,
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ eventId }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.get(`${itineraryPath(eventId)}`, context.bffToken));
  });

  server.registerTool("defender_portal_travel_itinerary_replace", {
    title: "Replace travel itinerary",
    description: "Replace the complete itinerary through Defender Portal. Send the latest expectedVersion from the previous response.",
    inputSchema: {
      ...itineraryInput,
      expectedVersion: version,
      defaultTimeZoneId: timeZoneIdSchema.nullable().optional(),
      stops: z.array(replaceStopInputSchema).max(200),
      legs: z.array(itineraryLegInputSchema).max(200),
      places: z.array(itineraryPlaceInputSchema).max(500),
    },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ eventId, expectedVersion, defaultTimeZoneId, stops, legs, places }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelWrite);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request(itineraryPath(eventId), jsonRequest("PUT", {
      expectedVersion,
      defaultTimeZoneId,
      stops,
      legs,
      places,
    }), context.bffToken));
  });

  server.registerTool("defender_portal_travel_itinerary_validate", {
    title: "Validate travel itinerary",
    description: "Validate an itinerary draft and return its warnings, timeline, and totals without saving it.",
    inputSchema: {
      ...itineraryInput,
      stops: z.array(itineraryStopInputSchema).max(200),
      legs: z.array(itineraryLegInputSchema).max(200),
      places: z.array(itineraryPlaceInputSchema).max(500),
    },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ eventId, stops, legs, places }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request(`${itineraryPath(eventId)}/validate`, jsonRequest("POST", {
      stops,
      legs,
      places,
    }), context.bffToken));
  });

  server.registerTool("defender_portal_travel_stop_upsert", {
    title: "Create or update itinerary stop",
    description: "Create a stop when its id is absent, or update that stop when its id is present. Every write requires the latest expectedVersion.",
    inputSchema: {
      ...itineraryInput,
      expectedVersion: version,
      stop: itineraryStopInputSchema,
    },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ eventId, expectedVersion, stop }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelWrite);
    if (denied) return denied;
    const path = stop.id ? `${itineraryPath(eventId)}/stops/${stop.id}` : `${itineraryPath(eventId)}/stops`;
    return executePortalTool(() => context.bff.request(path, jsonRequest(stop.id ? "PUT" : "POST", {
      expectedVersion,
      stop,
    }), context.bffToken));
  });

  server.registerTool("defender_portal_travel_stop_remove", {
    title: "Remove itinerary stop",
    description: "Remove a stop. Set confirm to true after the user approves removal. Cascade removes legs attached to this stop.",
    inputSchema: {
      ...itineraryInput,
      stopId: guid,
      expectedVersion: version,
      cascade: z.boolean().optional().default(false),
      confirm: z.boolean().describe("Must be true after the user approves this removal."),
    },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ eventId, stopId, expectedVersion, cascade, confirm }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelDelete);
    if (denied) return denied;
    if (confirm !== true) return errorResult("Removal requires confirm=true.");
    const query = new URLSearchParams({ cascade: String(cascade ?? false) });
    return executePortalTool(() => context.bff.request(
      `${itineraryPath(eventId)}/stops/${stopId}?${query}`,
      jsonRequest("DELETE", { expectedVersion }),
      context.bffToken,
    ));
  });

  server.registerTool("defender_portal_travel_leg_upsert", {
    title: "Create or update itinerary leg",
    description: "Create a leg when its id is absent, or update that leg when its id is present. Every write requires the latest expectedVersion.",
    inputSchema: {
      ...itineraryInput,
      expectedVersion: version,
      leg: itineraryLegInputSchema,
    },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ eventId, expectedVersion, leg }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelWrite);
    if (denied) return denied;
    const path = leg.id ? `${itineraryPath(eventId)}/legs/${leg.id}` : `${itineraryPath(eventId)}/legs`;
    return executePortalTool(() => context.bff.request(path, jsonRequest(leg.id ? "PUT" : "POST", {
      expectedVersion,
      leg,
    }), context.bffToken));
  });

  server.registerTool("defender_portal_travel_leg_remove", {
    title: "Remove itinerary leg",
    description: "Remove a leg. Set confirm to true after the user approves removal.",
    inputSchema: {
      ...itineraryInput,
      legId: guid,
      expectedVersion: version,
      confirm: z.boolean().describe("Must be true after the user approves this removal."),
    },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ eventId, legId, expectedVersion, confirm }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelDelete);
    if (denied) return denied;
    if (confirm !== true) return errorResult("Removal requires confirm=true.");
    return executePortalTool(() => context.bff.request(
      `${itineraryPath(eventId)}/legs/${legId}`,
      jsonRequest("DELETE", { expectedVersion }),
      context.bffToken,
    ));
  });

  server.registerTool("defender_portal_travel_leg_route", {
    title: "Compute itinerary leg route",
    description: "Compute route geometry for an itinerary leg. Every write requires the latest expectedVersion.",
    inputSchema: {
      ...itineraryInput,
      legId: guid,
      expectedVersion: version,
    },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ eventId, legId, expectedVersion }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelWrite);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request(
      `${itineraryPath(eventId)}/legs/${legId}/route`,
      jsonRequest("POST", { expectedVersion }),
      context.bffToken,
    ));
  });

  server.registerTool("defender_portal_travel_place_upsert", {
    title: "Create or update itinerary place",
    description: "Create a place when its id is absent, or update that place when its id is present. Every write requires the latest expectedVersion.",
    inputSchema: {
      ...itineraryInput,
      expectedVersion: version,
      place: itineraryPlaceInputSchema,
    },
    outputSchema: { data: z.unknown() },
    annotations: writeAnnotations,
  }, async ({ eventId, expectedVersion, place }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelWrite);
    if (denied) return denied;
    const path = place.id ? `${itineraryPath(eventId)}/places/${place.id}` : `${itineraryPath(eventId)}/places`;
    return executePortalTool(() => context.bff.request(path, jsonRequest(place.id ? "PUT" : "POST", {
      expectedVersion,
      place,
    }), context.bffToken));
  });

  server.registerTool("defender_portal_travel_place_remove", {
    title: "Remove itinerary place",
    description: "Remove a place. Set confirm to true after the user approves removal.",
    inputSchema: {
      ...itineraryInput,
      placeId: guid,
      expectedVersion: version,
      confirm: z.boolean().describe("Must be true after the user approves this removal."),
    },
    outputSchema: { data: z.unknown() },
    annotations: destructiveAnnotations,
  }, async ({ eventId, placeId, expectedVersion, confirm }) => {
    const denied = requireScope(context, PortalMcpScopes.TravelDelete);
    if (denied) return denied;
    if (confirm !== true) return errorResult("Removal requires confirm=true.");
    return executePortalTool(() => context.bff.request(
      `${itineraryPath(eventId)}/places/${placeId}`,
      jsonRequest("DELETE", { expectedVersion }),
      context.bffToken,
    ));
  });

  server.registerTool("defender_portal_travel_geo_search", {
    title: "Search travel locations",
    description: "Search airports, stations, hotels, cities, and other places through the Defender Portal BFF.",
    inputSchema: {
      query: z.string().min(2).max(200).refine((value) => value.trim().length >= 2),
      near: geoPointSchema.optional(),
      limit: z.number().int().min(1).max(10).optional(),
      lang: z.string().optional(),
    },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ query, near, limit, lang }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    const parameters = new URLSearchParams({ q: query });
    if (near) {
      parameters.set("lat", String(near.lat));
      parameters.set("lon", String(near.lng));
    }
    if (limit !== undefined) parameters.set("limit", String(limit));
    if (lang !== undefined) parameters.set("lang", lang);
    return executePortalTool(() => context.bff.get(
      `/api/travelcalendar/geo/search?${parameters}`,
      context.bffToken,
    ));
  });

  server.registerTool("defender_portal_travel_route_preview", {
    title: "Preview travel route",
    description: "Preview a route through the Defender Portal BFF without changing an itinerary.",
    inputSchema: {
      mode: z.enum(transportModes),
      points: z.array(geoPointSchema).min(2).max(25),
      departAt: isoDateTime.nullable().optional(),
    },
    outputSchema: { data: z.unknown() },
    annotations: readOnlyAnnotations,
  }, async ({ mode, points, departAt }) => {
    const denied = requireScope(context, PortalMcpScopes.Read);
    if (denied) return denied;
    return executePortalTool(() => context.bff.request("/api/travelcalendar/geo/route", jsonRequest("POST", {
      mode,
      points,
      departAt,
    }), context.bffToken));
  });

  server.registerPrompt("travel_plan_guide", {
    title: "Plan a travel itinerary",
    description: "Guide for creating, validating, and safely updating a Travel Calendar itinerary.",
  }, () => ({
    messages: [{
      role: "user",
      content: {
        type: "text",
        text: travelPlanGuide,
      },
    }],
  }));
}

function requireScope(context: TravelToolContext, scope: string) {
  return context.scopes.has(scope) ? undefined : errorResult(`Missing required Portal OAuth scope: ${scope}.`);
}

function itineraryPath(eventId: string): string {
  return `/api/travelcalendar/events/${eventId}/itinerary`;
}

function jsonRequest(method: "POST" | "PUT" | "DELETE", body: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

function isIanaTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const travelPlanGuide = [
  "1. Create the trip event with defender_portal_calendar_mutate using create_event, then note eventId. Use defender_portal_calendar_get to list events.",
  "2. Search each airport, station, hotel, and city with defender_portal_travel_geo_search. Use each result's suggestedKind, timeZoneId, and location.",
  "3. Build the full itinerary once with defender_portal_travel_itinerary_replace and expectedVersion 0. Give every stop an explicit id and IANA time zone. Give every leg a mode and offset-aware times.",
  "4. Check warnings with defender_portal_travel_itinerary_validate or read warnings from the replace response.",
  "5. Fix warnings with defender_portal_travel_leg_upsert or defender_portal_travel_stop_upsert. Always use the latest expectedVersion from the previous response. After a 409, reread with defender_portal_travel_itinerary_get.",
  "6. Optionally compute geometry with defender_portal_travel_leg_route or call defender_portal_travel_route_preview before committing.",
  "7. Send all times with an ISO 8601 UTC offset. Leave buffers of 120 minutes for flights, 20 for trains, 30 for ferries, and 10 for other transfers. Flights and ferries draw as arcs. Never remove anything until the user confirms; then send confirm: true.",
].join("\n");
