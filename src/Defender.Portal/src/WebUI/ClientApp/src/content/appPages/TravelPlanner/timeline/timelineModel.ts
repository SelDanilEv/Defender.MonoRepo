import {
  TRANSPORT_MODES,
  type ItineraryLeg,
  type ItineraryStop,
  type ItineraryWarning,
  type TimelineSegment,
  type TransportMode,
  type TravelItinerary,
} from "src/api/travelItinerary";
import type { PlannerSelection } from "../selection";
import { isValidTimeZone } from "../timeZoneDisplay";

type TimelineInput = Pick<TravelItinerary, "timeline" | "stops" | "legs" | "warnings" | "totals" | "defaultTimeZoneId">;

export interface TimelineEntry {
  sourceIndex: number;
  segment: TimelineSegment;
  dayKey: string;
  displayStart: Date;
  displayEnd: Date;
  timeZoneId: string;
  startTimeZoneId: string;
  endTimeZoneId: string;
  isContinuation: boolean;
  warnings: ItineraryWarning[];
  selection: PlannerSelection | null;
  stop: ItineraryStop | null;
  leg: ItineraryLeg | null;
  originStop: ItineraryStop | null;
  destinationStop: ItineraryStop | null;
}

export interface TimelineDay {
  dateKey: string;
  timeZoneId: string;
  dateSourceValue: Date;
  entries: TimelineEntry[];
}

export interface TimelineTotals {
  cityRows: Array<{ city: string; seconds: number }>;
  stopPlaceRows: Array<{ stopId: string; name: string; kind: ItineraryStop["kind"]; seconds: number }>;
  transitSeconds: number;
  costRows: Array<{ mode: TransportMode; currencyCode: string; amount: number }>;
}

export interface TimelineNowMarker {
  dayKey: string;
  timeZoneId: string;
  instant: Date;
  entryIndex: number;
}

export interface TimelineModel {
  days: TimelineDay[];
  totals: TimelineTotals;
  nowMarker: TimelineNowMarker | null;
}

interface OrderedSegment {
  segment: TimelineSegment;
  sourceIndex: number;
  start: number;
  end: number;
}

const HOUR_MS = 60 * 60 * 1000;

const safeTimeZone = (timeZoneId: string | null | undefined): string =>
  isValidTimeZone(timeZoneId) ? timeZoneId : "UTC";

const resolveTimeZone = (...candidates: Array<string | null | undefined>): string => {
  const valid = candidates.find(isValidTimeZone);
  return valid ?? "UTC";
};

const datePartsInZone = (instant: number, timeZoneId: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZoneId,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));

export const localDateKey = (instant: number, timeZoneId: string): string => {
  const parts = datePartsInZone(instant, timeZoneId);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const nextLocalDayBoundary = (instant: number, timeZoneId: string): number => {
  const currentDay = localDateKey(instant, timeZoneId);
  let lower = instant;
  let upper = instant + 36 * HOUR_MS;

  for (let attempt = 0; attempt < 3 && localDateKey(upper, timeZoneId) === currentDay; attempt += 1) {
    upper += 24 * HOUR_MS;
  }

  while (upper - lower > 1) {
    const midpoint = Math.floor((lower + upper) / 2);
    if (localDateKey(midpoint, timeZoneId) === currentDay) lower = midpoint;
    else upper = midpoint;
  }

  return upper;
};

const orderSegments = (timeline: TimelineSegment[]): OrderedSegment[] =>
  timeline
    .map((segment, sourceIndex) => ({
      segment,
      sourceIndex,
      start: Date.parse(segment.start),
      end: Date.parse(segment.end),
    }))
    .filter(({ start, end }) => Number.isFinite(start) && Number.isFinite(end))
    .sort((left, right) => left.start - right.start || left.sourceIndex - right.sourceIndex);

const getLinkedStops = (
  segment: TimelineSegment,
  legsById: Map<string, ItineraryLeg>,
  stopsById: Map<string, ItineraryStop>,
) => {
  const stop = segment.kind === "Stay" && segment.stopId ? stopsById.get(segment.stopId) ?? null : null;
  const leg = segment.kind === "Travel" && segment.legId ? legsById.get(segment.legId) ?? null : null;
  const originStop = leg ? stopsById.get(leg.fromStopId) ?? null : null;
  const destinationStop = leg ? stopsById.get(leg.toStopId) ?? null : null;
  return { stop, leg, originStop, destinationStop };
};

const explicitZoneFor = (
  item: OrderedSegment,
  stopsById: Map<string, ItineraryStop>,
  legsById: Map<string, ItineraryLeg>,
): string | null => {
  if (item.segment.kind === "Gap") return null;
  const linked = getLinkedStops(item.segment, legsById, stopsById);
  if (item.segment.kind === "Stay") return [item.segment.timeZoneId, linked.stop?.timeZoneId].find(isValidTimeZone) ?? null;
  return [item.segment.timeZoneId, linked.originStop?.timeZoneId].find(isValidTimeZone) ?? null;
};

const zoneFor = (
  item: OrderedSegment,
  index: number,
  ordered: OrderedSegment[],
  stopsById: Map<string, ItineraryStop>,
  legsById: Map<string, ItineraryLeg>,
  defaultTimeZoneId: string | null | undefined,
): string => {
  if (item.segment.kind === "Gap") {
    const nextZone = ordered.slice(index + 1).map((candidate) => explicitZoneFor(candidate, stopsById, legsById)).find(Boolean);
    const previousZone = ordered.slice(0, index).reverse().map((candidate) => explicitZoneFor(candidate, stopsById, legsById)).find(Boolean);
    return resolveTimeZone(nextZone, previousZone, defaultTimeZoneId);
  }

  const linked = getLinkedStops(item.segment, legsById, stopsById);
  const associatedZone = item.segment.kind === "Stay" ? linked.stop?.timeZoneId : linked.originStop?.timeZoneId;
  return resolveTimeZone(item.segment.timeZoneId, associatedZone, defaultTimeZoneId);
};

const arrivalZoneFor = (
  item: OrderedSegment,
  linked: ReturnType<typeof getLinkedStops>,
  defaultTimeZoneId: string | null | undefined,
  groupZone: string,
): string => item.segment.kind === "Travel"
  ? resolveTimeZone(linked.destinationStop?.timeZoneId, item.segment.timeZoneId, linked.originStop?.timeZoneId, defaultTimeZoneId)
  : groupZone;

const warningsFor = (segment: TimelineSegment, warnings: ItineraryWarning[]): ItineraryWarning[] =>
  warnings.filter((warning) =>
    (segment.stopId !== undefined && segment.stopId !== null && warning.stopIds.includes(segment.stopId)) ||
    (segment.legId !== undefined && segment.legId !== null && warning.legIds.includes(segment.legId)));

const selectionFor = (segment: TimelineSegment): PlannerSelection | null => {
  if (segment.kind === "Stay" && segment.stopId) return { type: "stop", id: segment.stopId };
  if (segment.kind === "Travel" && segment.legId) return { type: "leg", id: segment.legId };
  return null;
};

const splitSegment = (
  item: OrderedSegment,
  groupZone: string,
  arrivalZone: string,
  linked: ReturnType<typeof getLinkedStops>,
  warnings: ItineraryWarning[],
): TimelineEntry[] => {
  const ranges: Array<{ start: number; end: number; dayKey: string; continuation: boolean }> = [];
  if (item.end <= item.start) {
    ranges.push({ start: item.start, end: item.end, dayKey: localDateKey(item.start, groupZone), continuation: false });
  } else {
    let cursor = item.start;
    while (cursor < item.end) {
      const boundary = nextLocalDayBoundary(cursor, groupZone);
      const displayEnd = Math.min(item.end, boundary);
      ranges.push({
        start: cursor,
        end: displayEnd,
        dayKey: localDateKey(cursor, groupZone),
        continuation: cursor > item.start,
      });
      cursor = displayEnd;
    }
  }

  return ranges.map((range) => ({
    sourceIndex: item.sourceIndex,
    segment: item.segment,
    dayKey: range.dayKey,
    displayStart: new Date(range.start),
    displayEnd: new Date(range.end),
    timeZoneId: groupZone,
    startTimeZoneId: groupZone,
    endTimeZoneId: range.end === item.end ? arrivalZone : groupZone,
    isContinuation: range.continuation,
    warnings: warningsFor(item.segment, warnings),
    selection: selectionFor(item.segment),
    stop: linked.stop,
    leg: linked.leg,
    originStop: linked.originStop,
    destinationStop: linked.destinationStop,
  }));
};

const buildTotals = (input: TimelineInput, ordered: OrderedSegment[], stopsById: Map<string, ItineraryStop>): TimelineTotals => {
  const cityTotals = new Map<string, number>();
  const otherStayTotals = new Map<string, { stopId: string; name: string; kind: ItineraryStop["kind"]; seconds: number }>();
  const costsByMode = new Map<TransportMode, Map<string, number>>();

  for (const item of ordered) {
    if (item.segment.kind !== "Stay" || !item.segment.stopId) continue;
    const stop = stopsById.get(item.segment.stopId);
    if (!stop) continue;
    const seconds = Math.max(0, (item.end - item.start) / 1000);
    if (stop.kind === "City") cityTotals.set(stop.name, (cityTotals.get(stop.name) ?? 0) + seconds);
    else {
      const total = otherStayTotals.get(stop.id) ?? { stopId: stop.id, name: stop.name, kind: stop.kind, seconds: 0 };
      total.seconds += seconds;
      otherStayTotals.set(stop.id, total);
    }
  }

  for (const leg of input.legs) {
    if (leg.costAmount === undefined || leg.costAmount === null || !Number.isFinite(leg.costAmount)) continue;
    const currencyCode = leg.currencyCode?.trim();
    if (!currencyCode) continue;
    const totalsByCurrency = costsByMode.get(leg.mode) ?? new Map<string, number>();
    totalsByCurrency.set(currencyCode, (totalsByCurrency.get(currencyCode) ?? 0) + leg.costAmount);
    costsByMode.set(leg.mode, totalsByCurrency);
  }

  const modeOrder = new Map(TRANSPORT_MODES.map((mode, index) => [mode, index]));
  const costRows = [...costsByMode].flatMap(([mode, byCurrency]) =>
    [...byCurrency].map(([currencyCode, amount]) => ({ mode, currencyCode, amount })))
    .sort((left, right) => (modeOrder.get(left.mode) ?? 0) - (modeOrder.get(right.mode) ?? 0) || left.currencyCode.localeCompare(right.currencyCode));

  return {
    cityRows: [...cityTotals].map(([city, seconds]) => ({ city, seconds })).sort((left, right) => left.city.localeCompare(right.city)),
    stopPlaceRows: [...otherStayTotals.values()].sort((left, right) => {
      const leftOrder = stopsById.get(left.stopId)?.order ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = stopsById.get(right.stopId)?.order ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder || left.stopId.localeCompare(right.stopId);
    }),
    transitSeconds: input.totals.transitSeconds,
    costRows,
  };
};

const buildNowMarker = (
  now: Date,
  ordered: OrderedSegment[],
  daysByKey: Map<string, TimelineDay>,
  defaultTimeZoneId: string | null | undefined,
): TimelineNowMarker | null => {
  if (ordered.length === 0) return null;
  const nowMs = now.getTime();
  const firstStart = ordered[0].start;
  const lastEnd = Math.max(...ordered.map((item) => item.end));
  if (!Number.isFinite(nowMs) || nowMs < firstStart || nowMs >= lastEnd) return null;

  const active = [...daysByKey.values()].flatMap((day) => day.entries)
    .filter((entry) => entry.displayStart.getTime() <= nowMs && nowMs < entry.displayEnd.getTime())
    .sort((left, right) => left.displayStart.getTime() - right.displayStart.getTime())[0];
  const upcoming = [...daysByKey.values()].flatMap((day) => day.entries)
    .filter((entry) => entry.displayStart.getTime() > nowMs)
    .sort((left, right) => left.displayStart.getTime() - right.displayStart.getTime())[0];
  const previous = [...daysByKey.values()].flatMap((day) => day.entries)
    .filter((entry) => entry.displayEnd.getTime() <= nowMs)
    .sort((left, right) => right.displayEnd.getTime() - left.displayEnd.getTime())[0];
  const timeZoneId = active?.timeZoneId ?? upcoming?.timeZoneId ?? previous?.timeZoneId ?? resolveTimeZone(defaultTimeZoneId);
  const dayKey = localDateKey(nowMs, timeZoneId);
  const key = `${timeZoneId}\u0000${dayKey}`;
  let day = daysByKey.get(key);
  if (!day) {
    day = { dateKey: dayKey, timeZoneId, dateSourceValue: new Date(nowMs), entries: [] };
    daysByKey.set(key, day);
  }

  const entryIndex = active
    ? day.entries.indexOf(active)
    : Math.max(0, day.entries.findIndex((entry) => entry.displayStart.getTime() > nowMs));

  return { dayKey, timeZoneId, instant: new Date(nowMs), entryIndex: entryIndex < 0 ? day.entries.length : entryIndex };
};

export const buildTimelineModel = (input: TimelineInput, now: Date): TimelineModel => {
  const ordered = orderSegments(input.timeline);
  const stopsById = new Map(input.stops.map((stop) => [stop.id, stop]));
  const legsById = new Map(input.legs.map((leg) => [leg.id, leg]));
  const daysByKey = new Map<string, TimelineDay>();

  ordered.forEach((item, index) => {
    const groupZone = zoneFor(item, index, ordered, stopsById, legsById, input.defaultTimeZoneId);
    const linked = getLinkedStops(item.segment, legsById, stopsById);
    const arrivalZone = arrivalZoneFor(item, linked, input.defaultTimeZoneId, groupZone);
    const entries = splitSegment(item, groupZone, arrivalZone, linked, input.warnings);

    for (const entry of entries) {
      const key = `${entry.timeZoneId}\u0000${entry.dayKey}`;
      const day = daysByKey.get(key) ?? {
        dateKey: entry.dayKey,
        timeZoneId: entry.timeZoneId,
        dateSourceValue: entry.displayStart,
        entries: [],
      };
      day.entries.push(entry);
      daysByKey.set(key, day);
    }
  });

  for (const day of daysByKey.values()) {
    day.entries.sort((left, right) => left.displayStart.getTime() - right.displayStart.getTime() || left.sourceIndex - right.sourceIndex);
  }

  const nowMarker = buildNowMarker(now, ordered, daysByKey, input.defaultTimeZoneId);
  const days = [...daysByKey.values()].sort((left, right) =>
    left.dateSourceValue.getTime() - right.dateSourceValue.getTime() ||
    left.timeZoneId.localeCompare(right.timeZoneId) ||
    left.dateKey.localeCompare(right.dateKey));

  return {
    days,
    totals: buildTotals(input, ordered, stopsById),
    nowMarker,
  };
};

export const formatTimelineTime = (instant: Date, timeZoneId: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    timeZone: safeTimeZone(timeZoneId),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);

export const formatTimelineDate = (instant: Date, timeZoneId: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    timeZone: safeTimeZone(timeZoneId),
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(instant);
