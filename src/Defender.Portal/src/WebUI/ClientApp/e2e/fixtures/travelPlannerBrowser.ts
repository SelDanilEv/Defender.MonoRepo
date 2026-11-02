import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { BrowserContext, Page, TestInfo } from "@playwright/test";
import {
  VERSION_CONFLICT_CODE,
  type GeoSearchResult,
  type ItineraryLeg,
  type ItineraryLegInput,
  type ItineraryPlace,
  type ItineraryPlaceInput,
  type ItineraryStop,
  type ItineraryStopInput,
  type TravelItinerary,
} from "../../src/api/travelItinerary";
import { romeItinerary, ROME_EVENT_ID } from "./romeTrip";

export const PLANNER_ORIGIN = "http://127.0.0.1:4173";
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const PLANNER_PATH = "/travel-calendar/" + ROME_EVENT_ID + "/planner";
export const PLANNER_SESSION_KEY = "defender_apps:state";

export const searchFixture: GeoSearchResult = {
  name: "Florence",
  label: "Florence, Italy",
  location: { lat: 43.7696, lng: 11.2558 },
  country: "Italy",
  city: "Florence",
  kind: "place:city",
  suggestedKind: "City",
  timeZoneId: "Europe/Rome",
  source: "e2e",
};

const localMapStyle = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#e7ebef" },
    },
  ],
};

const mapStyleOrigin = new URL(MAP_STYLE_URL).origin;
const itineraryPath = "/api/travelcalendar/events/" + ROME_EVENT_ID + "/itinerary";

type MutationFailure = "conflict" | "failed";
type ApiBody = Record<string, unknown>;
type NetworkDecision = {
  url: string;
  method: string;
  action: "mocked-api" | "mocked-map-style" | "mocked-static-asset" | "blocked-external" | "continued-local";
};
type ApiWrite = { method: string; path: string; body: ApiBody };

export interface PlannerBrowserHarness {
  itinerary: TravelItinerary;
  sessionUserId: string;
  writes: ApiWrite[];
  apiRequests: Array<{ method: string; path: string; status?: number }>;
  networkDecisions: NetworkDecision[];
  consoleMessages: Array<{ type: string; text: string; url: string }>;
  pageErrors: string[];
  screenshotPaths: string[];
  mapStyleMockCount: number;
  setNextMutationFailure: (failure: "conflict" | "failed") => void;
}

const makeSession = (userId: string) => ({
  isAuthenticated: true,
  language: "en",
  token: "",
  user: {
    id: userId,
    nickname: "E2E user",
    email: "e2e@example.com",
    roles: ["User"],
    isEmailVerified: true,
    isPhoneVerified: false,
    createdDate: new Date(0).toISOString(),
  },
});

const nextFixtureId = (sequence: number) =>
  "00000000-0000-4000-8000-" + String(sequence).padStart(12, "0");

const jsonObject = (value: unknown): ApiBody =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as ApiBody
    : {};

const fulfill = async (route: import("@playwright/test").Route, status: number, body: unknown) => {
  await route.fulfill({ status, json: body });
};

export const installPlannerBrowserHarness = async (
  context: BrowserContext,
  page: Page,
  sessionUserId: string = romeItinerary.ownerUserId,
): Promise<PlannerBrowserHarness> => {
  let itinerary = structuredClone(romeItinerary) as TravelItinerary;
  let pendingFailure: MutationFailure | null = null;
  let idSequence = 10;
  const harness: PlannerBrowserHarness = {
    get itinerary() { return itinerary; },
    sessionUserId,
    writes: [],
    apiRequests: [],
    networkDecisions: [],
    consoleMessages: [],
    pageErrors: [],
    screenshotPaths: [],
    mapStyleMockCount: 0,
    setNextMutationFailure: (failure) => { pendingFailure = failure; },
  };
  const session = makeSession(sessionUserId);

  page.on("console", (message) => {
    harness.consoleMessages.push({
      type: message.type(),
      text: message.text(),
      url: message.location().url,
    });
  });
  page.on("pageerror", (error) => harness.pageErrors.push(error.stack ?? error.message));

  await page.addInitScript(({ storageKey, sessionValue }) => {
    localStorage.setItem(storageKey, JSON.stringify(sessionValue));
  }, { storageKey: PLANNER_SESSION_KEY, sessionValue: session });

  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method().toUpperCase();

    if (url.origin === mapStyleOrigin && url.pathname === "/styles/liberty") {
      harness.mapStyleMockCount += 1;
      harness.networkDecisions.push({ url: request.url(), method, action: "mocked-map-style" });
      await route.fulfill({ status: 200, json: localMapStyle });
      return;
    }

    const isFontStylesheet = url.hostname === "fonts.googleapis.com" && url.pathname === "/css2";
    const isEmbeddedScript = url.hostname === "telegram.org" && url.pathname === "/js/telegram-web-app.js"
      || url.hostname === "accounts.google.com" && url.pathname === "/gsi/client";
    const staticAssetType = isFontStylesheet ? "text/css" : isEmbeddedScript ? "application/javascript" : null;
    if (staticAssetType) {
      harness.networkDecisions.push({ url: request.url(), method, action: "mocked-static-asset" });
      await route.fulfill({ status: 200, contentType: staticAssetType, body: "" });
      return;
    }

    if (url.origin !== PLANNER_ORIGIN) {
      harness.networkDecisions.push({ url: request.url(), method, action: "blocked-external" });
      await route.abort();
      return;
    }

    if (!url.pathname.startsWith("/api/")) {
      harness.networkDecisions.push({ url: request.url(), method, action: "continued-local" });
      await route.continue();
      return;
    }

    const pathname = url.pathname.toLowerCase();
    harness.networkDecisions.push({ url: request.url(), method, action: "mocked-api" });
    harness.apiRequests.push({ method, path: pathname });

    if (pathname.endsWith("/authorization/check")) {
      await fulfill(route, 200, session);
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    if (pathname === itineraryPath.toLowerCase() && method === "GET") {
      await fulfill(route, 200, structuredClone(itinerary));
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    if (pathname === "/api/travelcalendar/geo/search" && method === "GET") {
      const query = (url.searchParams.get("q") ?? "").toLowerCase();
      const results = searchFixture.name.toLowerCase().includes(query) ? [searchFixture] : [];
      await fulfill(route, 200, results);
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    if (pathname === "/api/travelcalendar/geo/reverse" && method === "GET") {
      const location = {
        lat: Number(url.searchParams.get("lat") ?? 0),
        lng: Number(url.searchParams.get("lng") ?? 0),
      };
      await fulfill(route, 200, { ...searchFixture, location });
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    if (pathname === "/api/travelcalendar/geo/route" && method === "POST") {
      await fulfill(route, 200, {
        routeSource: "Straight",
        distanceMeters: 1000,
        durationSeconds: 600,
        geometry: "",
        isApproximation: true,
      });
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    if (pathname.startsWith(itineraryPath.toLowerCase() + "/") && method !== "GET") {
      const body = jsonObject(request.postDataJSON());
      harness.writes.push({ method, path: pathname, body });

      if (pendingFailure) {
        const failure = pendingFailure;
        pendingFailure = null;
        if (failure === "conflict") itinerary = { ...itinerary, version: itinerary.version + 1 };
        const status = failure === "conflict" ? 409 : 500;
        const detail = failure === "conflict"
          ? "The itinerary was changed elsewhere. The latest version is loaded, repeat your change."
          : "The change was not saved";
        await route.fulfill({
          status,
          contentType: "application/problem+json",
          json: {
            title: failure === "conflict" ? "Version conflict" : "Save failed",
            detail,
            code: failure === "conflict" ? VERSION_CONFLICT_CODE : "TRAVEL_ITINERARY_SAVE_FAILED",
            currentVersion: itinerary.version,
          },
        });
        harness.apiRequests[harness.apiRequests.length - 1].status = status;
        return;
      }

      const expectedVersion = Number(body.expectedVersion);
      if (expectedVersion !== itinerary.version) {
        const status = 409;
        await route.fulfill({
          status,
          contentType: "application/problem+json",
          json: {
            title: "Version conflict",
            detail: "The itinerary was changed elsewhere. The latest version is loaded, repeat your change.",
            code: VERSION_CONFLICT_CODE,
            currentVersion: itinerary.version,
          },
        });
        harness.apiRequests[harness.apiRequests.length - 1].status = status;
        return;
      }

      if (method === "POST" && pathname.endsWith("/stops")) {
        const input = body.stop as ItineraryStopInput;
        const stop: ItineraryStop = {
          id: nextFixtureId(idSequence++),
          order: itinerary.stops.reduce((max, item) => Math.max(max, item.order), -1) + 1,
          name: input.name,
          kind: input.kind,
          location: input.location,
          address: input.address ?? null,
          timeZoneId: input.timeZoneId ?? null,
          arriveAt: input.arriveAt ?? null,
          departAt: input.departAt ?? null,
          notes: input.notes ?? null,
          hotelRef: input.hotelRef ?? null,
        };
        itinerary = { ...itinerary, stops: [...itinerary.stops, stop], version: itinerary.version + 1 };
      } else if (method === "POST" && pathname.endsWith("/places")) {
        const input = body.place as ItineraryPlaceInput;
        const place: ItineraryPlace = {
          id: nextFixtureId(idSequence++),
          name: input.name,
          location: input.location,
          category: input.category ?? null,
          nearStopId: input.nearStopId ?? null,
          plannedStart: input.plannedStart ?? null,
          plannedDurationMinutes: input.plannedDurationMinutes ?? null,
          isMustVisit: input.isMustVisit,
          isVisited: input.isVisited,
          url: input.url ?? null,
          notes: input.notes ?? null,
        };
        itinerary = { ...itinerary, places: [...itinerary.places, place], version: itinerary.version + 1 };
      } else if (method === "POST" && pathname.endsWith("/legs")) {
        const input = body.leg as ItineraryLegInput;
        const leg: ItineraryLeg = {
          id: nextFixtureId(idSequence++),
          fromStopId: input.fromStopId,
          toStopId: input.toStopId,
          mode: input.mode,
          departAt: input.departAt ?? null,
          arriveAt: input.arriveAt ?? null,
          carrier: input.carrier ?? null,
          number: input.number ?? null,
          bookingRef: input.bookingRef ?? null,
          bookingUrl: input.bookingUrl ?? null,
          costAmount: input.costAmount ?? null,
          currencyCode: input.currencyCode ?? null,
          distanceMeters: input.distanceMeters ?? null,
          durationSeconds: input.durationSeconds ?? null,
          geometry: input.geometry ?? null,
          routeSource: input.routeSource ?? "Manual",
          status: input.status,
          notes: input.notes ?? null,
        };
        itinerary = { ...itinerary, legs: [...itinerary.legs, leg], version: itinerary.version + 1 };
      } else {
        const status = 404;
        await fulfill(route, status, { title: "Unmocked itinerary route", detail: pathname });
        harness.apiRequests[harness.apiRequests.length - 1].status = status;
        return;
      }

      itinerary = { ...itinerary, updatedAtUtc: "2026-11-02T00:00:00+00:00" };
      await fulfill(route, 200, structuredClone(itinerary));
      harness.apiRequests[harness.apiRequests.length - 1].status = 200;
      return;
    }

    await fulfill(route, 404, { title: "Unmocked Portal API route", detail: pathname });
    harness.apiRequests[harness.apiRequests.length - 1].status = 404;
  });

  return harness;
};

export const capturePlannerScreenshot = async (
  page: Page,
  harness: PlannerBrowserHarness,
  viewport: string,
) => {
  const screenshotPath = resolve(process.cwd(), "output/playwright", "travel-planner-" + viewport + ".png");
  await mkdir(dirname(screenshotPath), { recursive: true });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: screenshotPath, fullPage: true, animations: "disabled" });
  harness.screenshotPaths.push(screenshotPath);
};

export const writePlannerEvidence = async (
  page: Page,
  harness: PlannerBrowserHarness,
  testInfo: TestInfo,
) => {
  const evidenceDirectory = resolve(process.cwd(), "output/playwright");
  const name = testInfo.title.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
  const evidencePath = join(evidenceDirectory, "travel-planner-" + name + "-retry-" + testInfo.retry + ".json");
  await mkdir(evidenceDirectory, { recursive: true });
  await writeFile(evidencePath, JSON.stringify({
    test: testInfo.title,
    url: page.url(),
    viewport: page.viewportSize(),
    sessionUserId: harness.sessionUserId,
    itineraryOwnerUserId: romeItinerary.ownerUserId,
    writes: harness.writes,
    apiRequests: harness.apiRequests,
    networkDecisions: harness.networkDecisions,
    consoleMessages: harness.consoleMessages,
    pageErrors: harness.pageErrors,
    screenshotPaths: harness.screenshotPaths,
  }, null, 2), "utf8");
  return evidencePath;
};
