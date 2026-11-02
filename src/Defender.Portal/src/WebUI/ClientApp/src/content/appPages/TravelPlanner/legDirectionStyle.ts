import type { Theme } from "@mui/material";
import type { LegDirection } from "./legDirection";

export interface LegDirectionStyle {
  color: string;
  dashArray: number[] | null;
  cssBorderStyle: "solid" | "dashed" | "dotted";
  lineOffset: number;
}

export const getLegDirectionColor = (theme: Theme, direction: LegDirection): string => {
  switch (direction) {
    case "outbound": return theme.palette.primary.main;
    case "return": return theme.palette.warning.main;
    default: return theme.palette.secondary.main;
  }
};

const DASH_ARRAYS: Record<LegDirection, number[] | null> = {
  outbound: null,
  return: [2, 2],
  local: [0.5, 2],
};

// line-offset is relative to travel direction: the same sign puts a leg and its reverse on opposite sides
export const LEG_LINE_OFFSETS: Record<LegDirection, number> = {
  outbound: 4,
  return: 4,
  local: 0,
};

const BORDER_STYLES: Record<LegDirection, LegDirectionStyle["cssBorderStyle"]> = {
  outbound: "solid",
  return: "dashed",
  local: "dotted",
};

export const getLegDirectionStyle = (theme: Theme, direction: LegDirection): LegDirectionStyle => ({
  color: getLegDirectionColor(theme, direction),
  dashArray: DASH_ARRAYS[direction],
  cssBorderStyle: BORDER_STYLES[direction],
  lineOffset: LEG_LINE_OFFSETS[direction],
});
