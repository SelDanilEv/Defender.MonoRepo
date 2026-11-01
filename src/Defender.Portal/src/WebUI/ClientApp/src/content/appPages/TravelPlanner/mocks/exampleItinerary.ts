import type { GeoSearchResult, TravelItinerary } from "src/api/travelItinerary";

const WARSAW_HOME = "11111111-1111-4111-8111-111111111111";
const WARSAW_AIRPORT = "22222222-2222-4222-8222-222222222222";
const KUTAISI_AIRPORT = "33333333-3333-4333-8333-333333333333";
const TBILISI_HOTEL = "44444444-4444-4444-8444-444444444444";

export const EXAMPLE_EVENT_ID = "eeeeeeee-0000-4000-8000-000000000001";

export const exampleItinerary: TravelItinerary = {
  id: "dddddddd-0000-4000-8000-000000000001",
  eventId: EXAMPLE_EVENT_ID,
  ownerUserId: "cccccccc-0000-4000-8000-000000000001",
  version: 1,
  defaultTimeZoneId: "Europe/Warsaw",
  stops: [
    { id: WARSAW_HOME, order: 0, name: "Home, Warsaw", kind: "Home", location: { lat: 52.2297, lng: 21.0122 }, address: "Warsaw, Poland", timeZoneId: "Europe/Warsaw", arriveAt: null, departAt: "2026-12-10T05:00:00+01:00", notes: null, hotelRef: null },
    { id: WARSAW_AIRPORT, order: 1, name: "Warsaw Chopin Airport (WAW)", kind: "Airport", location: { lat: 52.1657, lng: 20.9671 }, address: "Zwirki i Wigury 1, Warsaw", timeZoneId: "Europe/Warsaw", arriveAt: "2026-12-10T05:35:00+01:00", departAt: "2026-12-10T07:55:00+01:00", notes: "Terminal A", hotelRef: null },
    { id: KUTAISI_AIRPORT, order: 2, name: "Kutaisi International Airport (KUT)", kind: "Airport", location: { lat: 42.1767, lng: 42.4826 }, address: "Kutaisi, Georgia", timeZoneId: "Asia/Tbilisi", arriveAt: "2026-12-10T14:40:00+04:00", departAt: "2026-12-10T15:30:00+04:00", notes: null, hotelRef: null },
    { id: TBILISI_HOTEL, order: 3, name: "Hotel in Tbilisi", kind: "Hotel", location: { lat: 41.6938, lng: 44.8015 }, address: "Old Tbilisi, Georgia", timeZoneId: "Asia/Tbilisi", arriveAt: "2026-12-10T19:30:00+04:00", departAt: "2026-12-14T11:00:00+04:00", notes: "Check-in after 14:00", hotelRef: "BKG-EXAMPLE-001" },
  ],
  legs: [
    { id: "aaaaaaa1-0000-4000-8000-000000000001", fromStopId: WARSAW_HOME, toStopId: WARSAW_AIRPORT, mode: "Taxi", departAt: "2026-12-10T05:00:00+01:00", arriveAt: "2026-12-10T05:35:00+01:00", carrier: null, number: null, bookingRef: null, bookingUrl: null, costAmount: 80, currencyCode: "PLN", distanceMeters: 12000, durationSeconds: 2100, geometry: null, routeSource: "Straight", status: "Planned", notes: null },
    { id: "aaaaaaa2-0000-4000-8000-000000000002", fromStopId: WARSAW_AIRPORT, toStopId: KUTAISI_AIRPORT, mode: "Flight", departAt: "2026-12-10T07:55:00+01:00", arriveAt: "2026-12-10T14:40:00+04:00", carrier: "Wizz Air", number: "W6 0000", bookingRef: "ABC123", bookingUrl: "https://example.com/booking/ABC123", costAmount: 249.9, currencyCode: "PLN", distanceMeters: 2300000, durationSeconds: 13500, geometry: null, routeSource: "GreatCircle", status: "Booked", notes: null },
    { id: "aaaaaaa3-0000-4000-8000-000000000003", fromStopId: KUTAISI_AIRPORT, toStopId: TBILISI_HOTEL, mode: "Transfer", departAt: "2026-12-10T15:30:00+04:00", arriveAt: "2026-12-10T19:30:00+04:00", carrier: "Georgian Bus", number: null, bookingRef: null, bookingUrl: null, costAmount: 60, currencyCode: "GEL", distanceMeters: 230000, durationSeconds: 14400, geometry: null, routeSource: "Straight", status: "Idea", notes: "Minibus or private transfer, about 4 h" },
  ],
  places: [
    { id: "bbbbbbb1-0000-4000-8000-000000000001", name: "Narikala Fortress", location: { lat: 41.6878, lng: 44.8083 }, category: "sight", nearStopId: TBILISI_HOTEL, plannedStart: "2026-12-11T10:00:00+04:00", plannedDurationMinutes: 120, isMustVisit: true, isVisited: false, url: "https://example.com/narikala", notes: null },
    { id: "bbbbbbb2-0000-4000-8000-000000000002", name: "Rustaveli Avenue", location: { lat: 41.6975, lng: 44.799 }, category: "walk", nearStopId: TBILISI_HOTEL, plannedStart: null, plannedDurationMinutes: 90, isMustVisit: false, isVisited: false, url: null, notes: "Evening stroll" },
  ],
  timeline: [
    { kind: "Travel", start: "2026-12-10T05:00:00+01:00", end: "2026-12-10T05:35:00+01:00", legId: "aaaaaaa1-0000-4000-8000-000000000001", timeZoneId: "Europe/Warsaw" },
    { kind: "Stay", start: "2026-12-10T05:35:00+01:00", end: "2026-12-10T07:55:00+01:00", stopId: WARSAW_AIRPORT, timeZoneId: "Europe/Warsaw" },
    { kind: "Travel", start: "2026-12-10T07:55:00+01:00", end: "2026-12-10T14:40:00+04:00", legId: "aaaaaaa2-0000-4000-8000-000000000002", timeZoneId: "Europe/Warsaw" },
    { kind: "Stay", start: "2026-12-10T14:40:00+04:00", end: "2026-12-10T15:30:00+04:00", stopId: KUTAISI_AIRPORT, timeZoneId: "Asia/Tbilisi" },
    { kind: "Travel", start: "2026-12-10T15:30:00+04:00", end: "2026-12-10T19:30:00+04:00", legId: "aaaaaaa3-0000-4000-8000-000000000003", timeZoneId: "Asia/Tbilisi" },
    { kind: "Stay", start: "2026-12-10T19:30:00+04:00", end: "2026-12-14T11:00:00+04:00", stopId: TBILISI_HOTEL, timeZoneId: "Asia/Tbilisi" },
  ],
  warnings: [],
  totals: {
    totalDistanceMeters: 2542000,
    transitSeconds: 30000,
    staySeconds: 326400,
    gapSeconds: 0,
    byMode: [
      { mode: "Taxi", distanceMeters: 12000, durationSeconds: 2100, legCount: 1 },
      { mode: "Flight", distanceMeters: 2300000, durationSeconds: 13500, legCount: 1 },
      { mode: "Transfer", distanceMeters: 230000, durationSeconds: 14400, legCount: 1 },
    ],
    costByCurrency: [{ currencyCode: "PLN", amount: 329.9 }, { currencyCode: "GEL", amount: 60 }],
  },
  createdAtUtc: "2026-11-01T00:00:00+00:00",
  updatedAtUtc: "2026-11-01T00:00:00+00:00",
};

export const exampleSearchResults: GeoSearchResult[] = [
  { name: "Tbilisi", label: "Tbilisi, Georgia", location: { lat: 41.6938, lng: 44.8015 }, country: "Georgia", city: "Tbilisi", kind: "place:city", suggestedKind: "City", timeZoneId: "Asia/Tbilisi", source: "photon" },
  { name: "Warsaw", label: "Warsaw, Poland", location: { lat: 52.2297, lng: 21.0122 }, country: "Poland", city: "Warsaw", kind: "place:city", suggestedKind: "City", timeZoneId: "Europe/Warsaw", source: "photon" },
];
