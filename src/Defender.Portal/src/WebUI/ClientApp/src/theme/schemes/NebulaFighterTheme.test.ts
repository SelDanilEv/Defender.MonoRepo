import { describe, expect, test } from "vitest";

import { NebulaFighterTheme } from "./NebulaFighterTheme";

describe("NebulaFighterTheme", () => {
  test("Tooltip_WhenNightThemeSelected_UsesReadableDarkSurface", () => {
    const tooltip = NebulaFighterTheme.components?.MuiTooltip?.styleOverrides?.tooltip;
    const arrow = NebulaFighterTheme.components?.MuiTooltip?.styleOverrides?.arrow;

    expect(tooltip).toMatchObject({
      backgroundColor: NebulaFighterTheme.palette.background.paper,
      color: NebulaFighterTheme.palette.text.primary,
    });
    expect(arrow).toMatchObject({ color: NebulaFighterTheme.palette.background.paper });
  });
});
