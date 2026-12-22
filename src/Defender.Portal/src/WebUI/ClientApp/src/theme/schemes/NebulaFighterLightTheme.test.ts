import { describe, expect, test } from "vitest";

import { NebulaFighterLightTheme } from "./NebulaFighterLightTheme";
import { NebulaFighterTheme } from "./NebulaFighterTheme";

describe("NebulaFighterLightTheme", () => {
  test("MuiToggleButtonStyling_WhenLightThemeBuilt_KeepsDarkThemeSizing", () => {
    const sizing = (theme: typeof NebulaFighterTheme) => {
      const slots = theme.components?.MuiToggleButton?.styleOverrides as Record<
        "root" | "sizeSmall" | "sizeMedium" | "sizeLarge",
        Record<string, unknown>
      >;
      const { color: _color, background: _background, ...root } = slots.root;
      delete root["&:hover, &.Mui-selected, &.Mui-selected:hover"];

      return { ...slots, root };
    };

    expect(sizing(NebulaFighterLightTheme)).toEqual(sizing(NebulaFighterTheme));
    expect(NebulaFighterLightTheme.components?.MuiToggleButtonGroup).toEqual(
      NebulaFighterTheme.components?.MuiToggleButtonGroup,
    );
  });

  test("ComponentOverrides_WhenLightThemeBuilt_ContainNoDarkOnlyColors", () => {
    const darkOnlyColors =
      /#111633|#CBCCD2|#070C27|#8C7CF0|#6A7199|rgba\(17, 22, 51|rgba\(203, 204, 210|rgba\(140, 124, 240|rgba\(255, ?255, ?255/i;

    const components = JSON.stringify(NebulaFighterLightTheme.components);

    expect(components.match(new RegExp(darkOnlyColors, "gi"))).toBeNull();
  });

  test("PaletteAndTypography_WhenLightThemeBuilt_UseLightValues", () => {
    const { palette, typography } = NebulaFighterLightTheme;

    expect(palette.divider).not.toBe(NebulaFighterTheme.palette.divider);
    expect(palette.action.hover).not.toBe(NebulaFighterTheme.palette.action.hover);
    expect(typography.caption.color).not.toBe(NebulaFighterTheme.typography.caption.color);
    expect(typography.subtitle1.color).not.toBe(NebulaFighterTheme.typography.subtitle1.color);
  });

  test("Tooltip_WhenLightThemeSelected_UsesReadableLightSurface", () => {
    const tooltip =
      NebulaFighterLightTheme.components?.MuiTooltip?.styleOverrides?.tooltip;
    const arrow =
      NebulaFighterLightTheme.components?.MuiTooltip?.styleOverrides?.arrow;

    expect(tooltip).toMatchObject({
      backgroundColor: NebulaFighterLightTheme.palette.background.paper,
      color: NebulaFighterLightTheme.palette.text.primary,
    });
    expect(arrow).toMatchObject({
      color: NebulaFighterLightTheme.palette.background.paper,
    });
  });
});
