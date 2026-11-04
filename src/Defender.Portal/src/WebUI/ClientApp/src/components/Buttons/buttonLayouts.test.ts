import { describe, expect, test } from "vitest";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import { compactIconButtonLayout, TOUCH_TARGET_SIZE_PX, touchTargetLayout } from "./buttonLayouts";

describe("compactIconButtonLayout", () => {
  test("IconButton_WhenUsedAsCompactAction_UsesCompactAccessibleTarget", () => {
    expect(compactIconButtonLayout).toMatchObject({
      width: 30,
      height: 30,
      minWidth: 30,
      p: 0,
    });
    expect(compactIconButtonLayout["& .MuiSvgIcon-root"]).toEqual({ fontSize: 20 });
    expect(compactIconButtonLayout["&:focus-visible"]).toBeDefined();
  });
});

describe("touchTargetLayout", () => {
  test("touchTargetLayout_WhenViewportIsMobile_RaisesInteractiveControlsToTouchTargetSize", () => {
    const layout = touchTargetLayout(NebulaFighterTheme);
    const mobileRule = layout[NebulaFighterTheme.breakpoints.down("sm")] as Record<string, unknown>;

    expect(Object.keys(layout)).toEqual([NebulaFighterTheme.breakpoints.down("sm")]);
    expect(Object.keys(mobileRule)[0]).toContain("& .MuiIconButton-root");
    expect(Object.values(mobileRule)[0]).toEqual({ minWidth: TOUCH_TARGET_SIZE_PX, minHeight: TOUCH_TARGET_SIZE_PX });
    expect(TOUCH_TARGET_SIZE_PX).toBe(40);
  });
});
