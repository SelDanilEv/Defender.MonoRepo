import type { Theme } from "@mui/material";
import type { Feature, FeatureCollection, LineString } from "geojson";
import type { TravelItinerary } from "src/api/travelItinerary";
import { legCoordinates } from "./geometry";
import { classifyLegDirections, type LegDirection } from "./legDirection";
import { getLegDirectionColor } from "./legDirectionStyle";
import { getTransportModeStyle } from "./transportModeStyle";

export interface LegFeatureProperties {
  legId: string;
  color: string;
  width: number;
  direction: LegDirection;
}

export const buildLegFeatures = (itinerary: TravelItinerary, theme: Theme, selectedLegId?: string | null): FeatureCollection<LineString, LegFeatureProperties> => {
  const directions = classifyLegDirections(itinerary);
  const features: Feature<LineString, LegFeatureProperties>[] = [];
  for (const leg of itinerary.legs) {
    const from = itinerary.stops.find((stop) => stop.id === leg.fromStopId);
    const to = itinerary.stops.find((stop) => stop.id === leg.toStopId);
    if (!from || !to) continue;
    const direction = directions[leg.id] ?? "local";
    const width = getTransportModeStyle(leg.mode).width;
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: legCoordinates(leg, from, to) },
      properties: {
        legId: leg.id,
        color: getLegDirectionColor(theme, direction),
        width: leg.id === selectedLegId ? width + 2 : width,
        direction,
      },
    });
  }
  return { type: "FeatureCollection", features };
};
