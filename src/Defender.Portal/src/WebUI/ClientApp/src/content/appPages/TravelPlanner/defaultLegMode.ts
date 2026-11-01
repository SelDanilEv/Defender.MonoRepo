import type { StopKind, TransportMode } from "src/api/travelItinerary";

export const defaultLegMode = (from: StopKind, to: StopKind): TransportMode => {
  if (from === "Airport" && to === "Airport") return "Flight";
  if (from === "Station" && to === "Station") return "Train";
  if (from === "Port" && to === "Port") return "Ferry";
  return "Transfer";
};
