import { themeCreator } from "src/theme/base";
import { DARK_THEME_NAME, LIGHT_THEME_NAME } from "src/theme/themeMode";
import { LEG_DIRECTIONS } from "./legDirection";
import { getLegDirectionColor, getLegDirectionStyle } from "./legDirectionStyle";

const LIGHT = themeCreator(LIGHT_THEME_NAME);
const DARK = themeCreator(DARK_THEME_NAME);

describe("legDirectionStyle", () => {
  test.each([["light", LIGHT], ["dark", DARK]])("getLegDirectionColor_When%sTheme_ReturnsThreeDistinctPaletteColors", (_name, theme) => {
    const colors = LEG_DIRECTIONS.map((direction) => getLegDirectionColor(theme, direction));

    expect(new Set(colors).size).toBe(3);
    expect(colors[0]).toBe(theme.palette.primary.main);
    expect(colors[1]).toBe(theme.palette.warning.main);
    expect(colors[2]).toBe(theme.palette.secondary.main);
  });

  test("getLegDirectionStyle_WhenDirectionsDiffer_VariesDashPatternBesidesColor", () => {
    const [outbound, returning, local] = LEG_DIRECTIONS.map((direction) => getLegDirectionStyle(LIGHT, direction));

    expect(outbound.dashArray).toBeNull();
    expect(outbound.cssBorderStyle).toBe("solid");
    expect(returning.dashArray).toEqual([2, 2]);
    expect(returning.cssBorderStyle).toBe("dashed");
    expect(local.dashArray).toEqual([0.5, 2]);
    expect(local.cssBorderStyle).toBe("dotted");
    expect([outbound.lineOffset, returning.lineOffset, local.lineOffset]).toEqual([4, 4, 0]);
  });
});
