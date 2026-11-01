import type { Theme } from "@mui/material";
import type { Feature, FeatureCollection, LineString } from "geojson";
import type { TravelItinerary } from "src/api/travelItinerary";
import { legCoordinates } from "./geometry";
import { getTransportModeColor, getTransportModeStyle } from "./transportModeStyle";

export interface LegFeatureProperties {
  legId: string;
  color: string;
  width: number;
  dashed: boolean;
}

export const buildLegFeatures = (itinerary: TravelItinerary, theme: Theme, selectedLegId?: string | null): FeatureCollection<LineString, LegFeatureProperties> => {
  const features: Feature<LineString, LegFeatureProperties>[] = [];
  for (const leg of itinerary.legs) {
    const from = itinerary.stops.find((stop) => stop.id === leg.fromStopId);
    const to = itinerary.stops.find((stop) => stop.id === leg.toStopId);
    if (!from || !to) continue;
    const style = getTransportModeStyle(leg.mode);
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: legCoordinates(leg, from, to) },
      properties: {
        legId: leg.id,
        color: getTransportModeColor(theme, leg.mode),
        width: leg.id === selectedLegId ? style.width + 2 : style.width,
        dashed: style.dashed,
      },
    });
  }
  return { type: "FeatureCollection", features };
};
