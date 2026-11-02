import type { TransportMode } from "src/api/travelItinerary";

export interface TransportModeStyle {
  width: number;
}

const MODE_STYLES: Record<TransportMode, TransportModeStyle> = {
  Walk: { width: 4 },
  Bicycle: { width: 4 },
  Car: { width: 4 },
  Taxi: { width: 4 },
  Bus: { width: 4 },
  Transfer: { width: 4 },
  Train: { width: 4 },
  Metro: { width: 4 },
  Tram: { width: 4 },
  Flight: { width: 4 },
  Ferry: { width: 4 },
  Rideshare: { width: 4 },
  Other: { width: 4 },
};

export const getTransportModeStyle = (mode: TransportMode): TransportModeStyle => MODE_STYLES[mode];

const ARC_MODES: ReadonlySet<TransportMode> = new Set<TransportMode>(["Flight", "Ferry"]);

export const usesGreatCircle = (mode: TransportMode): boolean => ARC_MODES.has(mode);
