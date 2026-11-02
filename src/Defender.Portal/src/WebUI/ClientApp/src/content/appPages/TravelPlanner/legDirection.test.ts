import type { ItineraryLeg, ItineraryStop, StopKind, TransportMode } from "src/api/travelItinerary";
import { classifyLegDirections } from "./legDirection";

const stop = (id: string, order: number, kind: StopKind, lat: number, lng: number, arriveAt: string | null = null, departAt: string | null = null): ItineraryStop => ({
  id, order, name: id, kind, location: { lat, lng }, address: null, timeZoneId: "Europe/Warsaw", arriveAt, departAt, notes: null, hotelRef: null,
});

const leg = (id: string, fromStopId: string, toStopId: string, departAt: string | null, mode: TransportMode = "Transfer"): ItineraryLeg => ({
  id, fromStopId, toStopId, mode, departAt, arriveAt: null, carrier: null, number: null, bookingRef: null, bookingUrl: null,
  costAmount: null, currencyCode: null, distanceMeters: null, durationSeconds: null, geometry: null, routeSource: "Straight", status: "Planned", notes: null,
});

const home = stop("home", 0, "Home", 52.2, 21.0);
const modlin = stop("modlin", 1, "Airport", 52.45, 20.65);
const ciampino = stop("ciampino", 2, "Airport", 41.8, 12.59);
const hotel = stop("hotel", 3, "Hotel", 41.9, 12.49, "2026-12-10T12:30:00+01:00", "2026-12-14T14:00:00+01:00");

const romeLegs = [
  leg("l1", "home", "modlin", "2026-12-10T05:00:00+01:00", "Car"),
  leg("l2", "modlin", "ciampino", "2026-12-10T08:30:00+01:00", "Flight"),
  leg("l3", "ciampino", "hotel", "2026-12-10T11:30:00+01:00"),
  leg("l4", "hotel", "ciampino", "2026-12-14T14:00:00+01:00"),
  leg("l5", "ciampino", "modlin", "2026-12-14T17:30:00+01:00", "Flight"),
  leg("l6", "modlin", "home", "2026-12-14T20:30:00+01:00", "Car"),
];

describe("classifyLegDirections", () => {
  test("classifyLegDirections_WhenRomeRoundTrip_SplitsOutboundAndReturn", () => {
    const result = classifyLegDirections({ stops: [home, modlin, ciampino, hotel], legs: romeLegs });

    expect(result).toEqual({ l1: "outbound", l2: "outbound", l3: "outbound", l4: "return", l5: "return", l6: "return" });
  });

  test("classifyLegDirections_WhenLegsAreListedOutOfOrder_UsesDepartureTimes", () => {
    const shuffled = [romeLegs[5], romeLegs[0], romeLegs[3], romeLegs[1], romeLegs[4], romeLegs[2]];

    const result = classifyLegDirections({ stops: [home, modlin, ciampino, hotel], legs: shuffled });

    expect(result.l3).toBe("outbound");
    expect(result.l4).toBe("return");
  });

  test("classifyLegDirections_WhenDayTripBetweenArrivalAndFinalDeparture_MarksItLocal", () => {
    const museum = stop("museum", 4, "Place", 41.89, 12.49);
    const legs = [
      ...romeLegs.slice(0, 3),
      leg("d1", "hotel", "museum", "2026-12-11T10:00:00+01:00", "Walk"),
      leg("d2", "museum", "hotel", "2026-12-11T14:00:00+01:00", "Walk"),
      ...romeLegs.slice(3),
    ];

    const result = classifyLegDirections({ stops: [home, modlin, ciampino, hotel, museum], legs });

    expect(result.d1).toBe("local");
    expect(result.d2).toBe("local");
    expect(result.l3).toBe("outbound");
    expect(result.l4).toBe("return");
  });

  test("classifyLegDirections_WhenOneWayTrip_MarksEverythingOutbound", () => {
    const result = classifyLegDirections({ stops: [home, modlin, ciampino, hotel], legs: romeLegs.slice(0, 3) });

    expect(Object.values(result)).toEqual(["outbound", "outbound", "outbound"]);
  });

  test("classifyLegDirections_WhenNoAccommodationStop_UsesFurthestStopFromOrigin", () => {
    const result = classifyLegDirections({
      stops: [home, modlin, ciampino],
      legs: [
        leg("a", "home", "modlin", "2026-12-10T05:00:00+01:00"),
        leg("b", "modlin", "ciampino", "2026-12-10T08:00:00+01:00"),
        leg("c", "ciampino", "modlin", "2026-12-12T08:00:00+01:00"),
        leg("d", "modlin", "home", "2026-12-12T12:00:00+01:00"),
      ],
    });

    expect(result).toEqual({ a: "outbound", b: "outbound", c: "return", d: "return" });
  });

  test("classifyLegDirections_WhenSeveralHotels_AnchorsOnTheLongestStay", () => {
    const shortHotel = stop("short", 4, "Hotel", 45, 15, "2026-12-11T10:00:00+01:00", "2026-12-11T20:00:00+01:00");
    const legs = [
      leg("a", "home", "short", "2026-12-10T05:00:00+01:00"),
      leg("b", "short", "hotel", "2026-12-11T20:00:00+01:00"),
      leg("c", "hotel", "home", "2026-12-14T14:00:00+01:00"),
    ];

    const result = classifyLegDirections({ stops: [home, hotel, shortHotel], legs });

    expect(result).toEqual({ a: "outbound", b: "outbound", c: "return" });
  });

  test("classifyLegDirections_WhenLegsHaveNoTimes_FallsBackToListOrder", () => {
    const legs = romeLegs.map((item) => ({ ...item, departAt: null }));

    const result = classifyLegDirections({ stops: [home, modlin, ciampino, hotel], legs });

    expect(result).toEqual({ l1: "outbound", l2: "outbound", l3: "outbound", l4: "return", l5: "return", l6: "return" });
  });

  test("classifyLegDirections_WhenAnchorIsNeverReached_MarksEverythingLocal", () => {
    const result = classifyLegDirections({ stops: [home, modlin, hotel], legs: [leg("a", "home", "modlin", "2026-12-10T05:00:00+01:00")] });

    expect(result).toEqual({ a: "local" });
  });

  test("classifyLegDirections_WhenSingleStopOrNoLegs_ReturnsEmptyOrLocal", () => {
    expect(classifyLegDirections({ stops: [home], legs: [] })).toEqual({});
    expect(classifyLegDirections({ stops: [home], legs: [leg("a", "home", "home", null)] })).toEqual({ a: "local" });
  });
});
