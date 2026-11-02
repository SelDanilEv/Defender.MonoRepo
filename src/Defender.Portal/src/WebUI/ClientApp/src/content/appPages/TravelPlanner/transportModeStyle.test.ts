import { TRANSPORT_MODES } from "src/api/travelItinerary";
import { TRANSPORT_MODE_ICONS } from "./TransportModeIcon";
import { getTransportModeStyle, usesGreatCircle } from "./transportModeStyle";

describe("transportModeStyle", () => {
  test("usesGreatCircle_WhenFlightOrFerry_IsTrueOtherwiseFalse", () => {
    expect(usesGreatCircle("Flight")).toBe(true);
    expect(usesGreatCircle("Ferry")).toBe(true);
    expect(usesGreatCircle("Car")).toBe(false);
  });

  test("everyTransportMode_HasLineWidthAndIcon", () => {
    expect(TRANSPORT_MODES).toHaveLength(13);
    for (const mode of TRANSPORT_MODES) {
      expect(getTransportModeStyle(mode).width).toBeGreaterThan(0);
      expect(TRANSPORT_MODE_ICONS[mode]).toBeDefined();
    }
  });
});
