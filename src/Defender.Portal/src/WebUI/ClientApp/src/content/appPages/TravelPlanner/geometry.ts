import type { GeoPoint, ItineraryLeg, ItineraryStop } from "src/api/travelItinerary";
import { usesGreatCircle } from "./transportModeStyle";

export type LngLatTuple = [number, number];

export const decodePolyline6 = (encoded: string): LngLatTuple[] => {
  const points: LngLatTuple[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  const readValue = (): number => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    lat += readValue();
    lng += readValue();
    points.push([lng / 1e6, lat / 1e6]);
  }
  return points;
};

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

const EARTH_RADIUS_METERS = 6_371_000;

export const distanceMeters = (from: GeoPoint, to: GeoPoint): number => {
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
};

export const greatCirclePoints = (from: GeoPoint, to: GeoPoint, segments = 64): LngLatTuple[] => {
  const lat1 = toRadians(from.lat);
  const lng1 = toRadians(from.lng);
  const lat2 = toRadians(to.lat);
  const lng2 = toRadians(to.lng);
  const delta = 2 * Math.asin(Math.sqrt(
    Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lng2 - lng1) / 2) ** 2));

  if (delta === 0) return [[from.lng, from.lat], [to.lng, to.lat]];

  const result: LngLatTuple[] = [];
  let previousLng = from.lng;
  for (let step = 0; step <= segments; step++) {
    const fraction = step / segments;
    const a = Math.sin((1 - fraction) * delta) / Math.sin(delta);
    const b = Math.sin(fraction * delta) / Math.sin(delta);
    const x = a * Math.cos(lat1) * Math.cos(lng1) + b * Math.cos(lat2) * Math.cos(lng2);
    const y = a * Math.cos(lat1) * Math.sin(lng1) + b * Math.cos(lat2) * Math.sin(lng2);
    const z = a * Math.sin(lat1) + b * Math.sin(lat2);
    let lng = toDegrees(Math.atan2(y, x));
    while (lng - previousLng > 180) lng -= 360;
    while (lng - previousLng < -180) lng += 360;
    previousLng = lng;
    result.push([lng, toDegrees(Math.atan2(z, Math.sqrt(x * x + y * y)))]);
  }
  return result;
};

export const legCoordinates = (leg: ItineraryLeg, from: ItineraryStop, to: ItineraryStop): LngLatTuple[] => {
  if (leg.geometry) {
    const decoded = decodePolyline6(leg.geometry);
    if (decoded.length >= 2) return decoded;
  }
  if (usesGreatCircle(leg.mode) || leg.routeSource === "GreatCircle") {
    return greatCirclePoints(from.location, to.location);
  }
  return [[from.location.lng, from.location.lat], [to.location.lng, to.location.lat]];
};

export const boundsOf = (points: GeoPoint[]): [LngLatTuple, LngLatTuple] | null => {
  if (points.length === 0) return null;
  const lngs = points.map((point) => point.lng);
  const lats = points.map((point) => point.lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
};
