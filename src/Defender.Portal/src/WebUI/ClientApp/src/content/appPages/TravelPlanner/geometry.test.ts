import { createTheme } from "@mui/material/styles";
import type { ItineraryLeg, ItineraryStop } from "src/api/travelItinerary";
import { exampleItinerary } from "./mocks/exampleItinerary";
import { boundsOf, decodePolyline6, distanceMeters, greatCirclePoints, legCoordinates } from "./geometry";
import { buildLegFeatures } from "./legFeatures";

const encodeValue = (value: number): string => {
  let rest = value < 0 ? ~(value << 1) : value << 1;
  let out = "";
  while (rest >= 0x20) {
    out += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
    rest >>= 5;
  }
  return out + String.fromCharCode(rest + 63);
};

const encodePolyline6 = (points: [number, number][]): string => {
  let lat = 0;
  let lng = 0;
  return points.map(([pointLat, pointLng]) => {
    const nextLat = Math.round(pointLat * 1e6);
    const nextLng = Math.round(pointLng * 1e6);
    const encoded = encodeValue(nextLat - lat) + encodeValue(nextLng - lng);
    lat = nextLat;
    lng = nextLng;
    return encoded;
  }).join("");
};

const stop = (id: string, lat: number, lng: number): ItineraryStop => ({ id, order: 0, name: id, kind: "City", location: { lat, lng } });
const leg = (overrides: Partial<ItineraryLeg>): ItineraryLeg => ({ id: "l", fromStopId: "a", toStopId: "b", mode: "Car", routeSource: "Straight", status: "Idea", ...overrides });

describe("geometry", () => {
  test("decodePolyline6_WhenEncodedWithSixDigitPrecision_ReturnsLngLatPairs", () => {
    const encoded = encodePolyline6([[52.2297, 21.0122], [41.6938, 44.8015]]);

    const decoded = decodePolyline6(encoded);

    expect(decoded).toHaveLength(2);
    expect(decoded[0][0]).toBeCloseTo(21.0122, 6);
    expect(decoded[0][1]).toBeCloseTo(52.2297, 6);
    expect(decoded[1][0]).toBeCloseTo(44.8015, 6);
    expect(decoded[1][1]).toBeCloseTo(41.6938, 6);
  });

  test("greatCirclePoints_WhenLongRoute_CurvesNorthOfStraightLine", () => {
    const warsaw = { lat: 52.1657, lng: 20.9671 };
    const kutaisi = { lat: 42.1767, lng: 42.4826 };

    const points = greatCirclePoints(warsaw, kutaisi, 8);

    expect(points).toHaveLength(9);
    expect(points[0][0]).toBeCloseTo(warsaw.lng, 6);
    expect(points[8][0]).toBeCloseTo(kutaisi.lng, 6);
    expect(points[4][1]).toBeGreaterThan((warsaw.lat + kutaisi.lat) / 2);
  });

  test("legCoordinates_WhenGeometryPresent_UsesDecodedGeometry", () => {
    const geometry = encodePolyline6([[10, 20], [11, 21], [12, 22]]);

    const coordinates = legCoordinates(leg({ geometry }), stop("a", 0, 0), stop("b", 1, 1));

    expect(coordinates).toHaveLength(3);
    expect(coordinates[1][0]).toBeCloseTo(21, 6);
  });

  test("legCoordinates_WhenFlightWithoutGeometry_ReturnsGreatCircleCurve", () => {
    const coordinates = legCoordinates(leg({ mode: "Flight" }), stop("a", 52, 21), stop("b", 42, 42));

    expect(coordinates.length).toBeGreaterThan(2);
  });

  test("legCoordinates_WhenCarWithoutGeometry_ReturnsStraightLine", () => {
    const coordinates = legCoordinates(leg({ mode: "Car" }), stop("a", 52, 21), stop("b", 42, 42));

    expect(coordinates).toEqual([[21, 52], [42, 42]]);
  });

  test("boundsOf_WhenPointsGiven_ReturnsSouthWestAndNorthEastCorners", () => {
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([{ lat: 1, lng: 5 }, { lat: 3, lng: 2 }])).toEqual([[2, 1], [5, 3]]);
  });

  test("buildLegFeatures_WhenExampleItinerary_ColorsOutboundAndWidensSelectedLeg", () => {
    const theme = createTheme();
    const flightId = "aaaaaaa2-0000-4000-8000-000000000002";

    const plain = buildLegFeatures(exampleItinerary, theme);
    const selected = buildLegFeatures(exampleItinerary, theme, flightId);

    const flight = plain.features.find((feature) => feature.properties.legId === flightId)!;
    expect(plain.features).toHaveLength(3);
    expect(flight.properties.direction).toBe("outbound");
    expect(flight.properties.color).toBe(theme.palette.primary.main);
    expect(selected.features.find((feature) => feature.properties.legId === flightId)!.properties.width).toBe(flight.properties.width + 2);
  });

  test("distanceMeters_WhenWarsawToRome_IsAboutOneThousandThreeHundredKilometers", () => {
    const meters = distanceMeters({ lat: 52.2297, lng: 21.0122 }, { lat: 41.9028, lng: 12.4964 });

    expect(meters).toBeGreaterThan(1_290_000);
    expect(meters).toBeLessThan(1_320_000);
    expect(distanceMeters({ lat: 1, lng: 1 }, { lat: 1, lng: 1 })).toBe(0);
  });
});
