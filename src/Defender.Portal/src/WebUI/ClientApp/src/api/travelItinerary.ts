import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import type { APICallFailure } from "src/api/APIWrapper/interfaces/APICallProps";
import type IUtils from "src/appUtils/interface";

export const STOP_KINDS = ["Home", "Airport", "Station", "Port", "Hotel", "City", "Place", "Other"] as const;
export type StopKind = (typeof STOP_KINDS)[number];

export const TRANSPORT_MODES = ["Walk", "Bicycle", "Car", "Taxi", "Bus", "Transfer", "Train", "Metro", "Tram", "Flight", "Ferry", "Rideshare", "Other"] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export const LEG_STATUSES = ["Idea", "Planned", "Booked"] as const;
export type LegStatus = (typeof LEG_STATUSES)[number];

export type RouteSource = "FossgisOsrm" | "Transitous" | "GreatCircle" | "Straight" | "Manual";
export type TimelineSegmentKind = "Stay" | "Travel" | "Gap";
export type WarningSeverity = "Info" | "Warning" | "Error";
export type WarningCode =
  | "LegOverlap"
  | "ArrivalAfterNextDeparture"
  | "MissingLeg"
  | "TransferBufferTooShort"
  | "StopOutsideTripDates"
  | "MissingTimeZone"
  | "NegativeDuration"
  | "OffsetZoneMismatch";

export const VERSION_CONFLICT_CODE = "TRAVEL_ITINERARY_VERSION_CONFLICT";
export const STOP_HAS_LEGS_CODE = "TRAVEL_ITINERARY_STOP_HAS_LEGS";

export interface GeoPoint { lat: number; lng: number; }

export interface ItineraryStop {
  id: string;
  order: number;
  name: string;
  kind: StopKind;
  location: GeoPoint;
  address?: string | null;
  timeZoneId?: string | null;
  arriveAt?: string | null;
  departAt?: string | null;
  notes?: string | null;
  hotelRef?: string | null;
}

export interface ItineraryLeg {
  id: string;
  fromStopId: string;
  toStopId: string;
  mode: TransportMode;
  departAt?: string | null;
  arriveAt?: string | null;
  carrier?: string | null;
  number?: string | null;
  bookingRef?: string | null;
  bookingUrl?: string | null;
  costAmount?: number | null;
  currencyCode?: string | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  geometry?: string | null;
  routeSource: RouteSource;
  status: LegStatus;
  notes?: string | null;
}

export interface ItineraryPlace {
  id: string;
  name: string;
  location: GeoPoint;
  category?: string | null;
  nearStopId?: string | null;
  plannedStart?: string | null;
  plannedDurationMinutes?: number | null;
  isMustVisit: boolean;
  isVisited: boolean;
  url?: string | null;
  notes?: string | null;
}

export interface TimelineSegment {
  kind: TimelineSegmentKind;
  start: string;
  end: string;
  stopId?: string | null;
  legId?: string | null;
  timeZoneId?: string | null;
}

export interface ItineraryWarning {
  code: WarningCode;
  severity: WarningSeverity;
  messageKey: string;
  stopIds: string[];
  legIds: string[];
}

export interface ModeTotal { mode: TransportMode; distanceMeters: number; durationSeconds: number; legCount: number; }
export interface CurrencyTotal { currencyCode: string; amount: number; }
export interface ItineraryTotals {
  totalDistanceMeters: number;
  transitSeconds: number;
  staySeconds: number;
  gapSeconds: number;
  byMode: ModeTotal[];
  costByCurrency: CurrencyTotal[];
}

export interface TravelItinerary {
  id: string;
  eventId: string;
  ownerUserId: string;
  version: number;
  defaultTimeZoneId?: string | null;
  stops: ItineraryStop[];
  legs: ItineraryLeg[];
  places: ItineraryPlace[];
  timeline: TimelineSegment[];
  warnings: ItineraryWarning[];
  totals: ItineraryTotals;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export type ItineraryStopInput = Omit<ItineraryStop, "id" | "order"> & { id?: string | null; order?: number | null };
export type ItineraryLegInput = Omit<ItineraryLeg, "id" | "routeSource"> & { id?: string | null; routeSource?: RouteSource | null };
export type ItineraryPlaceInput = Omit<ItineraryPlace, "id"> & { id?: string | null };

export interface GeoSearchResult {
  name: string;
  label?: string | null;
  location: GeoPoint;
  country?: string | null;
  city?: string | null;
  street?: string | null;
  houseNumber?: string | null;
  kind?: string | null;
  suggestedKind: StopKind;
  timeZoneId?: string | null;
  source: string;
}

export interface RoutePreviewRequest { mode: TransportMode; points: GeoPoint[]; departAt?: string | null; }
export interface RoutePreviewResponse {
  routeSource: RouteSource;
  distanceMeters: number;
  durationSeconds: number;
  geometry: string;
  isApproximation: boolean;
  notice?: string | null;
}

export class ItineraryApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly currentVersion?: number;

  constructor(failure: APICallFailure & { currentVersion?: number }) {
    super(failure.detail ?? failure.title ?? "UnhandledError");
    this.name = "ItineraryApiError";
    this.status = failure.status;
    this.code = failure.code;
    this.currentVersion = failure.currentVersion;
  }

  get isVersionConflict() {
    return this.status === 409 && (this.code === undefined || this.code === VERSION_CONFLICT_CODE);
  }

  get isStopHasLegs() {
    return this.status === 409 && this.code === STOP_HAS_LEGS_CODE;
  }
}

const base = "/api/travelcalendar";

const call = <T>(path: string, method: string, body?: unknown, utils?: IUtils | null, signal?: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    void APICallWrapper({
      url: `${base}${path}`,
      options: { method, signal, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
      utils,
      showError: false,
      doLock: false,
      onSuccess: async (response) => resolve((await response.json()) as T),
      onFailure: async (failure) => reject(new ItineraryApiError(failure)),
    });
  });

const itineraryPath = (eventId: string, suffix = "") => `/events/${eventId}/itinerary${suffix}`;

export const travelItineraryApi = {
  get: (eventId: string, utils?: IUtils | null) => call<TravelItinerary>(itineraryPath(eventId), "GET", undefined, utils),
  replace: (eventId: string, request: { expectedVersion: number; defaultTimeZoneId?: string | null; stops: ItineraryStopInput[]; legs: ItineraryLegInput[]; places: ItineraryPlaceInput[] }, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId), "PUT", request, utils),
  addStop: (eventId: string, expectedVersion: number, stop: ItineraryStopInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, "/stops"), "POST", { expectedVersion, stop }, utils),
  updateStop: (eventId: string, stopId: string, expectedVersion: number, stop: ItineraryStopInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/stops/${stopId}`), "PUT", { expectedVersion, stop }, utils),
  removeStop: (eventId: string, stopId: string, expectedVersion: number, cascade = false, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/stops/${stopId}?cascade=${cascade}`), "DELETE", { expectedVersion }, utils),
  reorderStops: (eventId: string, expectedVersion: number, stopIds: string[], utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, "/stops/reorder"), "POST", { expectedVersion, stopIds }, utils),
  addLeg: (eventId: string, expectedVersion: number, leg: ItineraryLegInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, "/legs"), "POST", { expectedVersion, leg }, utils),
  updateLeg: (eventId: string, legId: string, expectedVersion: number, leg: ItineraryLegInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/legs/${legId}`), "PUT", { expectedVersion, leg }, utils),
  removeLeg: (eventId: string, legId: string, expectedVersion: number, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/legs/${legId}`), "DELETE", { expectedVersion }, utils),
  computeLegRoute: (eventId: string, legId: string, expectedVersion: number, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/legs/${legId}/route`), "POST", { expectedVersion }, utils),
  addPlace: (eventId: string, expectedVersion: number, place: ItineraryPlaceInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, "/places"), "POST", { expectedVersion, place }, utils),
  updatePlace: (eventId: string, placeId: string, expectedVersion: number, place: ItineraryPlaceInput, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/places/${placeId}`), "PUT", { expectedVersion, place }, utils),
  removePlace: (eventId: string, placeId: string, expectedVersion: number, utils?: IUtils | null) =>
    call<TravelItinerary>(itineraryPath(eventId, `/places/${placeId}`), "DELETE", { expectedVersion }, utils),
};

export const travelGeoApi = {
  search: (query: string, options: { lat?: number; lon?: number; limit?: number; lang?: string; autocomplete?: boolean; signal?: AbortSignal } = {}, utils?: IUtils | null) => {
    const params = new URLSearchParams({ q: query });
    if (options.lat !== undefined) params.set("lat", String(options.lat));
    if (options.lon !== undefined) params.set("lon", String(options.lon));
    if (options.limit !== undefined) params.set("limit", String(options.limit));
    if (options.lang) params.set("lang", options.lang);
    if (options.autocomplete !== undefined) params.set("autocomplete", String(options.autocomplete));
    return call<GeoSearchResult[]>(`/geo/search?${params.toString()}`, "GET", undefined, utils, options.signal);
  },
  reverse: (point: GeoPoint, utils?: IUtils | null) =>
    call<GeoSearchResult>(`/geo/reverse?lat=${point.lat}&lng=${point.lng}`, "GET", undefined, utils),
  route: (request: RoutePreviewRequest, utils?: IUtils | null) =>
    call<RoutePreviewResponse>("/geo/route", "POST", request, utils),
};

export const toStopInput = ({ id, order, ...stop }: ItineraryStop): ItineraryStopInput => ({ id, order, ...stop });
export const toLegInput = (leg: ItineraryLeg): ItineraryLegInput => ({ ...leg });
export const toPlaceInput = (place: ItineraryPlace): ItineraryPlaceInput => ({ ...place });
