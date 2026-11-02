import type { GeoPoint, ItineraryLegInput, ItineraryPlaceInput, ItineraryStopInput } from "src/api/travelItinerary";

export type PlannerSelection =
  | { type: "stop"; id: string }
  | { type: "leg"; id: string }
  | { type: "place"; id: string };

export type PlannerDraft =
  | { type: "stop"; input: ItineraryStopInput; connectToPrevious: boolean }
  | { type: "place"; input: ItineraryPlaceInput }
  | { type: "leg"; input: ItineraryLegInput };

export type PlannerMapDraft =
  | { type: "stop" | "place"; name: string; location: GeoPoint }
  | { type: "leg"; from: GeoPoint; to: GeoPoint };

export type PickMode = "stop" | "place" | "connect" | null;
