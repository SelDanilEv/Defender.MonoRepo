import type { ItineraryLeg, ItineraryStop, TravelItinerary } from "src/api/travelItinerary";
import { distanceMeters } from "./geometry";

export type LegDirection = "outbound" | "return" | "local";

export const LEG_DIRECTIONS: readonly LegDirection[] = ["outbound", "return", "local"];

type ClassifierInput = Pick<TravelItinerary, "stops" | "legs">;

const stayDuration = (stop: ItineraryStop): number => {
  const arrive = Date.parse(stop.arriveAt ?? "");
  const depart = Date.parse(stop.departAt ?? "");
  return Number.isFinite(arrive) && Number.isFinite(depart) ? Math.max(0, depart - arrive) : 0;
};

const findAnchorStop = (stops: ItineraryStop[]): ItineraryStop | null => {
  if (stops.length < 2) return null;
  const hotels = stops.filter((stop) => stop.kind === "Hotel");
  if (hotels.length > 0) {
    return hotels.reduce((best, stop) => (stayDuration(stop) > stayDuration(best) ? stop : best));
  }
  const origin = stops[0];
  return stops.reduce((best, stop) =>
    distanceMeters(origin.location, stop.location) > distanceMeters(origin.location, best.location) ? stop : best);
};

const chronologicalLegs = (legs: ItineraryLeg[]): ItineraryLeg[] => {
  let carriedTime = 0;
  return legs
    .map((leg, index) => {
      const departure = Date.parse(leg.departAt ?? "");
      carriedTime = Number.isFinite(departure) ? departure : carriedTime;
      return { leg, index, time: carriedTime };
    })
    .sort((left, right) => left.time - right.time || left.index - right.index)
    .map(({ leg }) => leg);
};

export const classifyLegDirections = ({ stops, legs }: ClassifierInput): Record<string, LegDirection> => {
  const orderedStops = [...stops].sort((a, b) => a.order - b.order);
  const directions: Record<string, LegDirection> = Object.fromEntries(legs.map((leg) => [leg.id, "local"]));
  const anchor = findAnchorStop(orderedStops);
  if (!anchor) return directions;

  const chronological = chronologicalLegs(legs);
  const firstArrival = chronological.findIndex((leg) => leg.toStopId === anchor.id);
  if (firstArrival < 0) return directions;
  const lastDeparture = chronological.map((leg) => leg.fromStopId).lastIndexOf(anchor.id);

  chronological.forEach((leg, index) => {
    if (index <= firstArrival) directions[leg.id] = "outbound";
    else if (lastDeparture > firstArrival && index >= lastDeparture) directions[leg.id] = "return";
  });
  return directions;
};
