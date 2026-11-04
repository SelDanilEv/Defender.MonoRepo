import type { BrowserContext, Page, Route } from "@playwright/test";
import type { TravelCalendar, TravelEvent, TravelParticipant } from "../../src/api/travelCalendar";
import { PLANNER_ORIGIN, PLANNER_SESSION_KEY } from "./travelPlannerBrowser";

export const CALENDAR_PATH = "/travel-calendar";
export const CALENDAR_VIEWER_USER_ID = "cccccccc-0000-4000-8000-000000000001";
const OTHER_ORGANIZER_ID = "cccccccc-0000-4000-8000-000000000009";

const MAP_STYLE_ORIGIN = "https://tiles.openfreemap.org";

export interface CalendarBrowserHarness {
  calendar: TravelCalendar;
  apiRequests: Array<{ method: string; path: string; status: number }>;
  blockedExternalRequests: string[];
  pageErrors: string[];
  consoleErrors: string[];
}

const asIsoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const daysFromToday = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return asIsoDate(date);
};

const participant = (suffix: number, displayName: string, status: TravelParticipant["status"]): TravelParticipant => ({
  userId: `cccccccc-0000-4000-8000-0000000001${String(suffix).padStart(2, "0")}`,
  displayName,
  status,
});

const eventId = (suffix: number) => `eeeeeeee-0000-4000-8000-0000000002${String(suffix).padStart(2, "0")}`;

const baseEvent = (suffix: number, overrides: Partial<TravelEvent>): TravelEvent => ({
  id: eventId(suffix),
  version: 1,
  ownerUserId: CALENDAR_VIEWER_USER_ID,
  ownerDisplayName: "E2E user",
  title: `Event ${suffix}`,
  type: "Event",
  isMustVisit: false,
  queueOrder: suffix,
  participants: [],
  canEdit: true,
  canRespond: false,
  points: [],
  otherCostPln: 0,
  transportCostPln: 0,
  totalCostPln: 0,
  ...overrides,
});

export const buildCalendarFixture = (): TravelCalendar => {
  const events: TravelEvent[] = [
    baseEvent(1, {
      title: "Weekend in the Dolomites with an unusually long itinerary title that must wrap on narrow screens",
      type: "OvernightTrip",
      startDate: daysFromToday(2),
      endDate: daysFromToday(4),
      notes: "Bring crampons. Ferrata booking confirmed for Saturday morning.",
      participants: [
        participant(1, "Alexandra Konstantinopoulos-Wiśniewska", "Accepted"),
        participant(2, "Bob", "Pending"),
        participant(3, "Carol Declined", "Declined"),
      ],
      hotel: { isBooked: true, name: "Hotel Alpenrose Superior Panorama", address: "Via Roma 12, Cortina d'Ampezzo", bookingUrl: "https://example.test/booking", costPln: 1800 },
      mainPoint: "Tre Cime di Lavaredo circular hike",
      points: [
        { id: "p1", text: "Lago di Braies at sunrise before the crowds arrive", isChecked: true },
        { id: "p2", text: "Cinque Torri", isChecked: false },
      ],
      transportCostPln: 650,
      otherCostPln: 400,
      totalCostPln: 2850,
    }),
    baseEvent(2, { title: "Overlapping hiking weekend", type: "DayTrip", startDate: daysFromToday(3), endDate: daysFromToday(5) }),
    baseEvent(3, { title: "Day trip to the lake", type: "DayTrip", startDate: daysFromToday(8), endDate: daysFromToday(8), transportCostPln: 80, totalCostPln: 80 }),
    baseEvent(4, { title: "Concert", type: "Event", startDate: daysFromToday(10), endDate: daysFromToday(11), otherCostPln: 220, totalCostPln: 220 }),
    baseEvent(5, {
      title: "Spa weekend invitation from a friend with a long name",
      type: "Rest",
      startDate: daysFromToday(14),
      endDate: daysFromToday(15),
      ownerUserId: OTHER_ORGANIZER_ID,
      ownerDisplayName: "Maximilian Featherstonehaugh",
      canEdit: false,
      canRespond: true,
      myParticipationStatus: "Pending",
      participants: [participant(10, "E2E user", "Pending")],
    }),
    baseEvent(6, {
      title: "Family reunion",
      type: "Family",
      startDate: daysFromToday(18),
      endDate: daysFromToday(19),
      ownerUserId: OTHER_ORGANIZER_ID,
      ownerDisplayName: "Grandma",
      canEdit: false,
      canRespond: true,
      myParticipationStatus: "Accepted",
      participants: [participant(11, "E2E user", "Accepted")],
    }),
    baseEvent(7, {
      title: "Declined city break",
      type: "OvernightTrip",
      startDate: daysFromToday(22),
      endDate: daysFromToday(24),
      ownerUserId: OTHER_ORGANIZER_ID,
      ownerDisplayName: "Dave",
      canEdit: false,
      canRespond: true,
      myParticipationStatus: "Declined",
      participants: [participant(12, "E2E user", "Declined")],
    }),
    baseEvent(8, { title: "Queued: Iceland ring road in winter, every waterfall on the list", isMustVisit: true }),
    baseEvent(9, { title: "Queued: Lisbon", isMustVisit: true }),
  ];

  return {
    id: "dddddddd-0000-4000-8000-0000000000cc",
    version: 1,
    baseCity: "Warsaw",
    currency: "PLN",
    theme: "Light",
    vehicle: { name: "Car", fuelConsumptionLitersPer100Km: 6.5, fuelPricePlnPerLiter: 6.4 },
    holidays: [
      { date: daysFromToday(1), nameKey: "holiday.one", flag: "🇵🇱", type: "Public" },
      { date: daysFromToday(12), nameKey: "holiday.two", flag: "🇵🇱", type: "Public" },
    ],
    events,
    packingItems: [
      { id: "k1", text: "Passport", isChecked: true, order: 0 },
      { id: "k2", text: "Hiking boots, trekking poles, thermal underwear and the extra-long rain jacket", isChecked: false, order: 1 },
      { id: "k3", text: "Charger", isChecked: false, order: 2 },
    ],
    summary: {
      overnightTripCount: 2,
      hotelTotalPln: 1800,
      transportTotalPln: 730,
      otherTotalPln: 620,
      grandTotalPln: 3150,
      details: [
        { eventId: eventId(1), title: "Weekend in the Dolomites with an unusually long itinerary title", date: daysFromToday(2), hotelPln: 1800, transportPln: 650, otherPln: 400, totalPln: 2850 },
        { eventId: eventId(3), title: "Day trip to the lake", date: daysFromToday(8), hotelPln: 0, transportPln: 80, otherPln: 0, totalPln: 80 },
      ],
    },
    updatedAtUtc: "2026-11-01T00:00:00+00:00",
  };
};

export const calendarEventTitle = (suffix: number, calendar: TravelCalendar) =>
  calendar.events.find((item) => item.id === eventId(suffix))!.title;

const makeSession = () => ({
  isAuthenticated: true,
  language: "en",
  token: "",
  user: {
    id: CALENDAR_VIEWER_USER_ID,
    nickname: "E2E user",
    email: "e2e@example.com",
    roles: ["User"],
    isEmailVerified: true,
    isPhoneVerified: false,
    createdDate: new Date(0).toISOString(),
  },
});

const fulfillJson = (route: Route, status: number, body: unknown) => route.fulfill({ status, json: body });

export const installCalendarBrowserHarness = async (context: BrowserContext, page: Page): Promise<CalendarBrowserHarness> => {
  const calendar = buildCalendarFixture();
  const session = makeSession();
  const harness: CalendarBrowserHarness = { calendar, apiRequests: [], blockedExternalRequests: [], pageErrors: [], consoleErrors: [] };

  page.on("pageerror", (error) => harness.pageErrors.push(error.stack ?? error.message));
  page.on("console", (message) => {
    if (message.type() === "error") harness.consoleErrors.push(message.text());
  });

  await page.addInitScript(({ storageKey, sessionValue }) => {
    localStorage.setItem(storageKey, JSON.stringify(sessionValue));
  }, { storageKey: PLANNER_SESSION_KEY, sessionValue: session });

  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method().toUpperCase();

    const isFontStylesheet = url.hostname === "fonts.googleapis.com" && url.pathname === "/css2";
    const isEmbeddedScript = url.hostname === "telegram.org" && url.pathname === "/js/telegram-web-app.js"
      || url.hostname === "accounts.google.com" && url.pathname === "/gsi/client";
    if (isFontStylesheet || isEmbeddedScript) {
      await route.fulfill({ status: 200, contentType: isFontStylesheet ? "text/css" : "application/javascript", body: "" });
      return;
    }

    if (url.origin !== PLANNER_ORIGIN) {
      if (url.origin !== MAP_STYLE_ORIGIN) harness.blockedExternalRequests.push(request.url());
      await route.abort();
      return;
    }

    if (!url.pathname.startsWith("/api/")) {
      await route.continue();
      return;
    }

    const pathname = url.pathname.toLowerCase();
    const respond = async (status: number, body: unknown) => {
      harness.apiRequests.push({ method, path: pathname, status });
      await fulfillJson(route, status, body);
    };

    if (pathname.endsWith("/authorization/check")) return respond(200, session);
    if (pathname === "/api/travelcalendar" && method === "GET") return respond(200, structuredClone(calendar));
    if (pathname === "/api/travelcalendar/users" && method === "GET") return respond(200, []);
    return respond(404, { title: "Unmocked Portal API route", detail: pathname });
  });

  return harness;
};
