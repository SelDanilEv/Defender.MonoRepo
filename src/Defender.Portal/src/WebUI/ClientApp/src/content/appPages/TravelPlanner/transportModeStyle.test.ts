import { createTheme } from "@mui/material/styles";
import { TRANSPORT_MODES } from "src/api/travelItinerary";
import { TRANSPORT_MODE_ICONS } from "./TransportModeIcon";
import { getTransportModeColor, getTransportModeStyle, usesGreatCircle } from "./transportModeStyle";

describe("transportModeStyle", () => {
  test("getTransportModeStyle_WhenModeIsFlightOrFerry_IsDashed", () => {
    expect(getTransportModeStyle("Flight").dashed).toBe(true);
    expect(getTransportModeStyle("Ferry").dashed).toBe(true);
  });

  test.each(["Walk", "Car", "Train", "Taxi", "Bus"] as const)("getTransportModeStyle_WhenModeIs%s_IsSolid", (mode) => {
    expect(getTransportModeStyle(mode).dashed).toBe(false);
  });

  test("usesGreatCircle_WhenFlightOrFerry_IsTrueOtherwiseFalse", () => {
    expect(usesGreatCircle("Flight")).toBe(true);
    expect(usesGreatCircle("Ferry")).toBe(true);
    expect(usesGreatCircle("Car")).toBe(false);
  });

  test("everyTransportMode_HasStyleThemeColorAndIcon", () => {
    const theme = createTheme();
    expect(TRANSPORT_MODES).toHaveLength(13);
    for (const mode of TRANSPORT_MODES) {
      expect(getTransportModeStyle(mode).width).toBeGreaterThan(0);
      expect(getTransportModeColor(theme, mode)).toBeTruthy();
      expect(TRANSPORT_MODE_ICONS[mode]).toBeDefined();
    }
  });
});
