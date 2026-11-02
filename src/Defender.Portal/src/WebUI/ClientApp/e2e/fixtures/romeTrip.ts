const HOME = "11111111-1111-4111-8111-111111111111";
const MODLIN = "22222222-2222-4222-8222-222222222222";
const CIAMPINO = "33333333-3333-4333-8333-333333333333";
const ROME_HOTEL = "44444444-4444-4444-8444-444444444444";

export const ROME_EVENT_ID = "eeeeeeee-0000-4000-8000-0000000000aa";

const leg = (n: number, fromStopId: string, toStopId: string, mode: string, departAt: string, arriveAt: string, extra: Record<string, unknown> = {}) => ({
  id: `aaaaaaa${n}-0000-4000-8000-00000000000${n}`,
  fromStopId,
  toStopId,
  mode,
  departAt,
  arriveAt,
  carrier: null,
  number: null,
  bookingRef: null,
  bookingUrl: null,
  costAmount: null,
  currencyCode: null,
  distanceMeters: null,
  durationSeconds: null,
  geometry: null,
  routeSource: "Straight",
  status: "Planned",
  notes: null,
  ...extra,
});

const stop = (order: number, id: string, name: string, kind: string, lat: number, lng: number, arriveAt: string | null, departAt: string | null, extra: Record<string, unknown> = {}) => ({
  id,
  order,
  name,
  kind,
  location: { lat, lng },
  address: null,
  timeZoneId: "Europe/Warsaw",
  arriveAt,
  departAt,
  notes: null,
  hotelRef: null,
  ...extra,
});

const legs = [
  leg(1, HOME, MODLIN, "Car", "2026-12-10T05:00:00+01:00", "2026-12-10T06:00:00+01:00", { distanceMeters: 45000, durationSeconds: 3600 }),
  leg(2, MODLIN, CIAMPINO, "Flight", "2026-12-10T08:30:00+01:00", "2026-12-10T10:55:00+01:00", { carrier: "Ryanair", number: "FR 1234", routeSource: "GreatCircle", distanceMeters: 1300000, durationSeconds: 8700, status: "Booked" }),
  leg(3, CIAMPINO, ROME_HOTEL, "Transfer", "2026-12-10T11:30:00+01:00", "2026-12-10T12:30:00+01:00", { distanceMeters: 18000, durationSeconds: 3600 }),
  leg(4, ROME_HOTEL, CIAMPINO, "Transfer", "2026-12-14T14:00:00+01:00", "2026-12-14T15:00:00+01:00", { distanceMeters: 18000, durationSeconds: 3600 }),
  leg(5, CIAMPINO, MODLIN, "Flight", "2026-12-14T17:30:00+01:00", "2026-12-14T19:45:00+01:00", { carrier: "Ryanair", number: "FR 4321", routeSource: "GreatCircle", distanceMeters: 1300000, durationSeconds: 8100, status: "Booked" }),
  leg(6, MODLIN, HOME, "Car", "2026-12-14T20:30:00+01:00", "2026-12-14T21:30:00+01:00", { distanceMeters: 45000, durationSeconds: 3600 }),
];

const travel = (index: number, start: string, end: string) => ({ kind: "Travel", start, end, legId: legs[index].id, timeZoneId: "Europe/Warsaw" });
const stay = (stopId: string, start: string, end: string) => ({ kind: "Stay", start, end, stopId, timeZoneId: "Europe/Warsaw" });

export const romeItinerary = {
  id: "dddddddd-0000-4000-8000-0000000000aa",
  eventId: ROME_EVENT_ID,
  ownerUserId: "cccccccc-0000-4000-8000-000000000001",
  version: 1,
  defaultTimeZoneId: "Europe/Warsaw",
  stops: [
    stop(0, HOME, "Home, Warsaw", "Home", 52.2297, 21.0122, null, "2026-12-10T05:00:00+01:00", { address: "Warsaw, Poland" }),
    stop(1, MODLIN, "Warsaw Modlin Airport (WMI)", "Airport", 52.4511, 20.6518, "2026-12-10T06:00:00+01:00", "2026-12-10T08:30:00+01:00"),
    stop(2, CIAMPINO, "Rome Ciampino Airport (CIA)", "Airport", 41.7994, 12.5949, "2026-12-10T10:55:00+01:00", "2026-12-10T11:30:00+01:00"),
    stop(3, ROME_HOTEL, "Hotel Roma Centro", "Hotel", 41.9028, 12.4964, "2026-12-10T12:30:00+01:00", "2026-12-14T14:00:00+01:00", { address: "Via Nazionale 10, Rome", hotelRef: "BKG-ROME-001" }),
  ],
  legs,
  places: [
    { id: "bbbbbbb1-0000-4000-8000-000000000001", name: "Colosseum", location: { lat: 41.8902, lng: 12.4922 }, category: "sight", nearStopId: ROME_HOTEL, plannedStart: "2026-12-11T10:00:00+01:00", plannedDurationMinutes: 120, isMustVisit: true, isVisited: false, url: null, notes: null },
  ],
  timeline: [
    travel(0, "2026-12-10T05:00:00+01:00", "2026-12-10T06:00:00+01:00"),
    stay(MODLIN, "2026-12-10T06:00:00+01:00", "2026-12-10T08:30:00+01:00"),
    travel(1, "2026-12-10T08:30:00+01:00", "2026-12-10T10:55:00+01:00"),
    stay(CIAMPINO, "2026-12-10T10:55:00+01:00", "2026-12-10T11:30:00+01:00"),
    travel(2, "2026-12-10T11:30:00+01:00", "2026-12-10T12:30:00+01:00"),
    stay(ROME_HOTEL, "2026-12-10T12:30:00+01:00", "2026-12-14T14:00:00+01:00"),
    travel(3, "2026-12-14T14:00:00+01:00", "2026-12-14T15:00:00+01:00"),
    stay(CIAMPINO, "2026-12-14T15:00:00+01:00", "2026-12-14T17:30:00+01:00"),
    travel(4, "2026-12-14T17:30:00+01:00", "2026-12-14T19:45:00+01:00"),
    stay(MODLIN, "2026-12-14T19:45:00+01:00", "2026-12-14T20:30:00+01:00"),
    travel(5, "2026-12-14T20:30:00+01:00", "2026-12-14T21:30:00+01:00"),
  ],
  warnings: [
    { code: "TransferBufferTooShort", severity: "Warning", messageKey: "TransferBufferTooShort", stopIds: [CIAMPINO], legIds: [legs[2].id] },
  ],
  totals: {
    totalDistanceMeters: 2852000,
    transitSeconds: 28800,
    staySeconds: 400000,
    gapSeconds: 0,
    byMode: [],
    costByCurrency: [],
  },
  createdAtUtc: "2026-11-01T00:00:00+00:00",
  updatedAtUtc: "2026-11-01T00:00:00+00:00",
};
