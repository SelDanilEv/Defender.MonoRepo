import type { TravelItinerary } from "src/api/travelItinerary";
import { themeCreator } from "src/theme/base";
import { DARK_THEME_NAME, LIGHT_THEME_NAME } from "src/theme/themeMode";
import { exampleItinerary } from "./mocks/exampleItinerary";
import { buildLegFeatures } from "./legFeatures";

const [taxi, flight, transfer] = exampleItinerary.legs;
const [home, airport, kutaisi, hotel] = exampleItinerary.stops;

const roundTrip: TravelItinerary = {
  ...exampleItinerary,
  legs: [
    ...exampleItinerary.legs,
    { ...transfer, id: "back-1", fromStopId: hotel.id, toStopId: kutaisi.id, departAt: "2026-12-14T11:00:00+04:00", arriveAt: "2026-12-14T15:00:00+04:00" },
    { ...flight, id: "back-2", fromStopId: kutaisi.id, toStopId: airport.id, departAt: "2026-12-14T17:00:00+04:00", arriveAt: "2026-12-14T19:00:00+01:00" },
    { ...taxi, id: "back-3", fromStopId: airport.id, toStopId: home.id, departAt: "2026-12-14T20:00:00+01:00", arriveAt: "2026-12-14T20:35:00+01:00" },
  ],
};

describe("buildLegFeatures", () => {
  test.each([["light", LIGHT_THEME_NAME], ["dark", DARK_THEME_NAME]])("buildLegFeatures_When%sTheme_MapsDirectionsToPaletteColors", (_name, themeName) => {
    const theme = themeCreator(themeName);

    const byId = Object.fromEntries(buildLegFeatures(roundTrip, theme).features.map((feature) => [feature.properties.legId, feature.properties]));

    expect(byId[taxi.id]).toMatchObject({ direction: "outbound", color: theme.palette.primary.main });
    expect(byId[transfer.id]).toMatchObject({ direction: "outbound", color: theme.palette.primary.main });
    expect(byId["back-1"]).toMatchObject({ direction: "return", color: theme.palette.warning.main });
    expect(byId["back-3"]).toMatchObject({ direction: "return", color: theme.palette.warning.main });
  });

  test("buildLegFeatures_WhenModesDiffer_KeepsDirectionColorIndependentOfMode", () => {
    const theme = themeCreator(LIGHT_THEME_NAME);

    const colors = buildLegFeatures(exampleItinerary, theme).features.map((feature) => feature.properties.color);

    expect(new Set(colors).size).toBe(1);
  });
});
