import type {
  ItineraryLeg,
  ItineraryStop,
  ItineraryWarning,
  TimelineSegment,
  TravelItinerary,
} from "src/api/travelItinerary";
import { buildTimelineModel, formatTimelineTime } from "./timelineModel";

type TimelineInput = Pick<TravelItinerary, "timeline" | "stops" | "legs" | "warnings" | "totals" | "defaultTimeZoneId">;

const makeInput = (overrides: Partial<TimelineInput> = {}): TimelineInput => ({
  timeline: [],
  stops: [],
  legs: [],
  warnings: [],
  defaultTimeZoneId: null,
  totals: {
    totalDistanceMeters: 0,
    transitSeconds: 0,
    staySeconds: 0,
    gapSeconds: 0,
    byMode: [],
    costByCurrency: [],
  },
  ...overrides,
});

const makeStop = (
  id: string,
  name: string,
  kind: ItineraryStop["kind"] = "Place",
  timeZoneId?: string | null,
  address?: string | null,
): ItineraryStop => ({
  id,
  order: 0,
  name,
  kind,
  location: { lat: 0, lng: 0 },
  ...(timeZoneId === undefined ? {} : { timeZoneId }),
  ...(address === undefined ? {} : { address }),
});

const makeLeg = (overrides: Partial<ItineraryLeg> & Pick<ItineraryLeg, "id">): ItineraryLeg => ({
  id: overrides.id,
  fromStopId: "warsaw",
  toStopId: "tbilisi",
  mode: "Flight",
  routeSource: "Straight",
  status: "Planned",
  ...overrides,
});

const makeSegment = (
  kind: TimelineSegment["kind"],
  start: string,
  end: string,
  related: Pick<TimelineSegment, "stopId" | "legId" | "timeZoneId"> = {},
): TimelineSegment => ({ kind, start, end, ...related });

const makeWarning = (overrides: Partial<ItineraryWarning> & Pick<ItineraryWarning, "code">): ItineraryWarning => ({
  severity: "Warning",
  messageKey: "travel.warning.test",
  stopIds: [],
  legIds: [],
  ...overrides,
});

const entriesOf = (model: ReturnType<typeof buildTimelineModel>) => model.days.flatMap((day) => day.entries);

describe("buildTimelineModel", () => {
  test("buildTimelineModel_WhenOffsetsSortOppositeToText_SortsByParsedInstant", () => {
    const input = makeInput({
      stops: [makeStop("tbilisi", "Tbilisi", "City", "Asia/Tbilisi"), makeStop("warsaw", "Warsaw", "City", "Europe/Warsaw")],
      timeline: [
        makeSegment("Stay", "2026-12-10T10:00:00+04:00", "2026-12-10T11:00:00+04:00", { stopId: "tbilisi" }),
        makeSegment("Stay", "2026-12-10T07:55:00+01:00", "2026-12-10T08:55:00+01:00", { stopId: "warsaw" }),
      ],
    });

    expect(entriesOf(buildTimelineModel(input, new Date("2026-12-01T00:00:00Z"))).map((entry) => entry.segment.stopId))
      .toEqual(["tbilisi", "warsaw"]);
  });

  test("buildTimelineModel_WhenTravelRunsFromWarsawToTbilisi_UsesLocalDayAndEndpointZones", () => {
    const input = makeInput({
      stops: [
        makeStop("warsaw", "Warsaw", "City", "Europe/Warsaw"),
        makeStop("tbilisi", "Tbilisi", "City", "Asia/Tbilisi"),
      ],
      legs: [makeLeg({ id: "flight", fromStopId: "warsaw", toStopId: "tbilisi" })],
      timeline: [
        makeSegment("Stay", "2026-12-10T05:00:00+01:00", "2026-12-10T07:00:00+01:00", { stopId: "warsaw" }),
        makeSegment("Travel", "2026-12-10T07:55:00+01:00", "2026-12-10T14:40:00+04:00", { legId: "flight" }),
        makeSegment("Stay", "2026-12-10T19:30:00+04:00", "2026-12-10T21:00:00+04:00", { stopId: "tbilisi" }),
      ],
    });

    const model = buildTimelineModel(input, new Date("2026-12-01T00:00:00Z"));
    const travel = entriesOf(model).find((entry) => entry.segment.kind === "Travel");

    expect(model.days.map(({ dateKey, timeZoneId }) => [dateKey, timeZoneId])).toEqual([
      ["2026-12-10", "Europe/Warsaw"],
      ["2026-12-10", "Asia/Tbilisi"],
    ]);
    expect(travel).toBeDefined();
    expect(travel?.startTimeZoneId).toBe("Europe/Warsaw");
    expect(travel?.endTimeZoneId).toBe("Asia/Tbilisi");
    expect(formatTimelineTime(travel!.displayStart, travel!.startTimeZoneId, "en-GB")).toBe("07:55");
    expect(formatTimelineTime(travel!.displayEnd, travel!.endTimeZoneId, "en-GB")).toBe("14:40");
  });

  test("buildTimelineModel_WhenStayCrossesLocalMidnights_SplitsRowsWithoutRepeatingTotals", () => {
    const stay = makeSegment("Stay", "2026-12-10T19:30:00+04:00", "2026-12-14T11:00:00+04:00", {
      stopId: "hotel",
      timeZoneId: "Asia/Tbilisi",
    });
    const input = makeInput({
      stops: [makeStop("hotel", "Tbilisi Hotel", "Hotel", "Asia/Tbilisi")],
      timeline: [stay],
    });

    const model = buildTimelineModel(input, new Date("2026-12-01T00:00:00Z"));
    const splitEntries = entriesOf(model);

    expect(splitEntries.map((entry) => entry.dayKey)).toEqual([
      "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14",
    ]);
    expect(splitEntries.map((entry) => entry.sourceIndex)).toEqual([0, 0, 0, 0, 0]);
    expect(splitEntries.every((entry) => entry.segment === stay)).toBe(true);
    expect(splitEntries[0].isContinuation).toBe(false);
    expect(splitEntries.slice(1).every((entry) => entry.isContinuation)).toBe(true);
    expect(splitEntries.reduce((seconds, entry) => seconds + (entry.displayEnd.getTime() - entry.displayStart.getTime()) / 1000, 0))
      .toBe(87.5 * 60 * 60);
    expect(model.totals.stopPlaceRows).toEqual([{ stopId: "hotel", name: "Tbilisi Hotel", kind: "Hotel", seconds: 87.5 * 60 * 60 }]);
  });

  test("buildTimelineModel_WhenWarsawSpringDaylightSavingStarts_ConservesElapsedTimeAcrossLocalDays", () => {
    const start = "2026-03-28T23:00:00+01:00";
    const end = "2026-03-30T00:00:00+02:00";
    const stay = makeSegment("Stay", start, end, { stopId: "hotel", timeZoneId: "Europe/Warsaw" });
    const input = makeInput({
      stops: [makeStop("hotel", "Warsaw Hotel", "Hotel", "Europe/Warsaw")],
      timeline: [stay],
    });

    const entries = entriesOf(buildTimelineModel(input, new Date("2026-03-01T00:00:00Z")));
    const entryDurations = entries.map((entry) => (entry.displayEnd.getTime() - entry.displayStart.getTime()) / 1000);
    const elapsedSeconds = (Date.parse(end) - Date.parse(start)) / 1000;

    expect(entries.map((entry) => entry.dayKey)).toEqual(["2026-03-28", "2026-03-29"]);
    expect(entryDurations).toEqual([60 * 60, 23 * 60 * 60]);
    expect(entryDurations.reduce((total, seconds) => total + seconds, 0)).toBe(elapsedSeconds);
    expect(elapsedSeconds).toBe(24 * 60 * 60);
  });

  test.each([
    ["next segment zone", "Asia/Tbilisi", "Europe/Warsaw", "Asia/Tbilisi", "Europe/Warsaw"],
    ["prior segment zone", "Asia/Tbilisi", undefined, undefined, "Asia/Tbilisi"],
    ["itinerary default", undefined, undefined, "Europe/Warsaw", "Europe/Warsaw"],
    ["UTC fallback", undefined, undefined, undefined, "UTC"],
  ])("buildTimelineModel_WhenGapHasNoZone_Uses%s", (_label, previousZone, nextZone, defaultZone, expectedZone) => {
    const timeline: TimelineSegment[] = [];
    if (previousZone || nextZone) {
      timeline.push(makeSegment("Stay", "2026-12-10T05:00:00Z", "2026-12-10T06:00:00Z", {
        stopId: "previous",
        ...(previousZone ? { timeZoneId: previousZone } : {}),
      }));
    }
    timeline.push(makeSegment("Gap", "2026-12-10T06:00:00Z", "2026-12-10T07:00:00Z"));
    if (nextZone) {
      timeline.push(makeSegment("Stay", "2026-12-10T07:00:00Z", "2026-12-10T08:00:00Z", {
        stopId: "next",
        timeZoneId: nextZone,
      }));
    }
    const model = buildTimelineModel(makeInput({ timeline, defaultTimeZoneId: defaultZone }), new Date("2026-12-01T00:00:00Z"));

    expect(entriesOf(model).find((entry) => entry.segment.kind === "Gap")?.timeZoneId).toBe(expectedZone);
  });

  test("buildTimelineModel_WhenSegmentsHaveWarningsAndEntities_MapsWarningsAndSelections", () => {
    const input = makeInput({
      stops: [makeStop("warsaw", "Warsaw", "City", "Europe/Warsaw"), makeStop("tbilisi", "Tbilisi", "City", "Asia/Tbilisi")],
      legs: [makeLeg({ id: "flight" })],
      warnings: [
        makeWarning({ code: "MissingTimeZone", stopIds: ["warsaw"] }),
        makeWarning({ code: "TransferBufferTooShort", legIds: ["flight"] }),
      ],
      timeline: [
        makeSegment("Stay", "2026-12-10T05:00:00Z", "2026-12-10T06:00:00Z", { stopId: "warsaw" }),
        makeSegment("Travel", "2026-12-10T06:00:00Z", "2026-12-10T07:00:00Z", { legId: "flight" }),
        makeSegment("Gap", "2026-12-10T07:00:00Z", "2026-12-10T08:00:00Z"),
      ],
    });
    const entries = entriesOf(buildTimelineModel(input, new Date("2026-12-01T00:00:00Z")));

    expect(entries[0].selection).toEqual({ type: "stop", id: "warsaw" });
    expect(entries[0].warnings.map((warning) => warning.code)).toEqual(["MissingTimeZone"]);
    expect(entries[1].selection).toEqual({ type: "leg", id: "flight" });
    expect(entries[1].warnings.map((warning) => warning.code)).toEqual(["TransferBufferTooShort"]);
    expect(entries[2].selection).toBeNull();
    expect(entries[2].warnings).toEqual([]);
  });

  test("buildTimelineModel_WhenNowIsInsideTrip_ReturnsLocalDayAndInsertionIndex", () => {
    const input = makeInput({
      stops: [makeStop("tbilisi", "Tbilisi", "City", "Asia/Tbilisi")],
      timeline: [makeSegment("Stay", "2026-12-10T10:00:00+04:00", "2026-12-10T14:00:00+04:00", { stopId: "tbilisi" })],
    });
    const model = buildTimelineModel(input, new Date("2026-12-10T08:30:00Z"));

    expect(model.nowMarker).toEqual(expect.objectContaining({
      dayKey: "2026-12-10",
      timeZoneId: "Asia/Tbilisi",
      entryIndex: 0,
    }));
    expect(buildTimelineModel(input, new Date("2026-12-10T05:00:00Z")).nowMarker).toBeNull();
    expect(buildTimelineModel(input, new Date("2026-12-10T11:00:00Z")).nowMarker).toBeNull();
  });

  test("buildTimelineModel_WhenStayIsNotLinkedToCity_DoesNotParseAddressAsCity", () => {
    const input = makeInput({
      stops: [
        makeStop("city", "Warsaw", "City", "Europe/Warsaw"),
        makeStop("hotel", "Warsaw Hotel", "Hotel", "Europe/Warsaw", "Warsaw, Poland"),
        makeStop("place", "Old Town", "Place", "Europe/Warsaw", "Warsaw, Poland"),
      ],
      timeline: [
        makeSegment("Stay", "2026-12-10T00:00:00Z", "2026-12-10T02:00:00Z", { stopId: "city" }),
        makeSegment("Stay", "2026-12-10T02:00:00Z", "2026-12-10T05:00:00Z", { stopId: "hotel" }),
        makeSegment("Stay", "2026-12-10T05:00:00Z", "2026-12-10T06:00:00Z", { stopId: "place" }),
      ],
    });
    const totals = buildTimelineModel(input, new Date("2026-12-01T00:00:00Z")).totals;

    expect(totals.cityRows).toEqual([{ city: "Warsaw", seconds: 2 * 60 * 60 }]);
    expect(totals.stopPlaceRows).toEqual([
      { stopId: "hotel", name: "Warsaw Hotel", kind: "Hotel", seconds: 3 * 60 * 60 },
      { stopId: "place", name: "Old Town", kind: "Place", seconds: 60 * 60 },
    ]);
  });

  test("buildTimelineModel_WhenCostsHaveDifferentCurrencies_KeepsModeAndCurrencySeparate", () => {
    const input = makeInput({
      legs: [
        makeLeg({ id: "flight-pln", mode: "Flight", costAmount: 100, currencyCode: "PLN" }),
        makeLeg({ id: "flight-eur", mode: "Flight", costAmount: 20, currencyCode: "EUR" }),
        makeLeg({ id: "taxi-pln", mode: "Taxi", costAmount: 50, currencyCode: "PLN" }),
        makeLeg({ id: "car-null", mode: "Car", costAmount: null, currencyCode: "PLN" }),
        makeLeg({ id: "bus-null", mode: "Bus", costAmount: 10, currencyCode: null }),
      ],
      timeline: [makeSegment("Travel", "2026-12-10T07:00:00Z", "2026-12-10T09:00:00Z", { legId: "flight-pln" })],
      totals: {
        totalDistanceMeters: 0,
        transitSeconds: 12_345,
        staySeconds: 0,
        gapSeconds: 0,
        byMode: [],
        costByCurrency: [],
      },
    });
    const totals = buildTimelineModel(input, new Date("2026-12-01T00:00:00Z")).totals;

    expect(totals.transitSeconds).toBe(12_345);
    expect(totals.costRows).toEqual([
      { mode: "Taxi", currencyCode: "PLN", amount: 50 },
      { mode: "Flight", currencyCode: "EUR", amount: 20 },
      { mode: "Flight", currencyCode: "PLN", amount: 100 },
    ]);
  });

  test("buildTimelineModel_WhenSegmentZoneIsInvalid_UsesValidStopOrDefaultZone", () => {
    const input = makeInput({
      stops: [makeStop("city", "Tbilisi", "City", "Mars/Base")],
      defaultTimeZoneId: "Asia/Tbilisi",
      timeline: [makeSegment("Stay", "2026-12-10T06:00:00Z", "2026-12-10T07:00:00Z", {
        stopId: "city",
        timeZoneId: "Mars/Base",
      })],
    });

    expect(buildTimelineModel(input, new Date("2026-12-01T00:00:00Z")).days[0].timeZoneId).toBe("Asia/Tbilisi");
  });
});
