import type { TravelItinerary } from "src/api/travelItinerary";
import { isValidTimeZone } from "./timeZoneDisplay";

export interface TripDateRange {
  start: Date;
  end: Date;
}

export const getTripDateRange = ({ stops, legs }: Pick<TravelItinerary, "stops" | "legs">): TripDateRange | null => {
  const instants = [
    ...stops.flatMap((stop) => [stop.arriveAt, stop.departAt]),
    ...legs.flatMap((leg) => [leg.departAt, leg.arriveAt]),
  ]
    .map((value) => Date.parse(value ?? ""))
    .filter(Number.isFinite);
  if (instants.length === 0) return null;
  return { start: new Date(Math.min(...instants)), end: new Date(Math.max(...instants)) };
};

export const formatTripDateRange = (range: TripDateRange, locale: string, timeZoneId: string | null | undefined, joinRange: (start: string, end: string) => string): string => {
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: isValidTimeZone(timeZoneId) ? timeZoneId : "UTC",
  });
  const start = format.format(range.start);
  const end = format.format(range.end);
  return start === end ? start : joinRange(start, end);
};
