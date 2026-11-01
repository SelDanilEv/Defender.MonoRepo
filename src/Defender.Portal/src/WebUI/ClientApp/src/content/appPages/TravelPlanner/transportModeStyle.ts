import type { Theme } from "@mui/material";
import type { TransportMode } from "src/api/travelItinerary";

type ModePaletteKey = "primary" | "secondary" | "success" | "warning" | "error" | "info";

export interface TransportModeStyle {
  paletteKey: ModePaletteKey;
  dashed: boolean;
  width: number;
}

const MODE_STYLES: Record<TransportMode, TransportModeStyle> = {
  Walk: { paletteKey: "success", dashed: false, width: 3 },
  Bicycle: { paletteKey: "success", dashed: false, width: 4 },
  Car: { paletteKey: "primary", dashed: false, width: 4 },
  Taxi: { paletteKey: "warning", dashed: false, width: 4 },
  Bus: { paletteKey: "info", dashed: false, width: 4 },
  Transfer: { paletteKey: "info", dashed: false, width: 4 },
  Train: { paletteKey: "secondary", dashed: false, width: 4 },
  Metro: { paletteKey: "secondary", dashed: false, width: 3 },
  Tram: { paletteKey: "secondary", dashed: false, width: 3 },
  Flight: { paletteKey: "error", dashed: true, width: 3 },
  Ferry: { paletteKey: "info", dashed: true, width: 3 },
  Rideshare: { paletteKey: "warning", dashed: false, width: 3 },
  Other: { paletteKey: "primary", dashed: true, width: 2 },
};

export const getTransportModeStyle = (mode: TransportMode): TransportModeStyle => MODE_STYLES[mode];

export const getTransportModeColor = (theme: Theme, mode: TransportMode): string =>
  theme.palette[MODE_STYLES[mode].paletteKey].main;

export const DASH_PATTERN: [number, number] = [2, 2];

const ARC_MODES: ReadonlySet<TransportMode> = new Set<TransportMode>(["Flight", "Ferry"]);

export const usesGreatCircle = (mode: TransportMode): boolean => ARC_MODES.has(mode);
