import { fireEvent, render, screen } from "@testing-library/react";

import ThemeProvider from "src/theme/ThemeProvider";
import AppTooltip from "./index";

const renderThemed = (node: React.ReactNode) => render(<ThemeProvider>{node}</ThemeProvider>);

describe("AppTooltip", () => {
  test("hover_WhenTitleGiven_ShowsTooltipText", async () => {
    renderThemed(
      <AppTooltip title="Helpful hint">
        <button type="button">target</button>
      </AppTooltip>,
    );

    fireEvent.mouseOver(screen.getByText("target"));

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.textContent).toContain("Helpful hint");
  });

  test("render_WhenArrowNotSpecified_RendersArrow", async () => {
    renderThemed(
      <AppTooltip title="Helpful hint">
        <button type="button">target</button>
      </AppTooltip>,
    );

    fireEvent.mouseOver(screen.getByText("target"));

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.querySelector(".MuiTooltip-arrow")).not.toBeNull();
  });

  test("render_WhenArrowDisabled_OmitsArrow", async () => {
    renderThemed(
      <AppTooltip title="Helpful hint" arrow={false}>
        <button type="button">target</button>
      </AppTooltip>,
    );

    fireEvent.mouseOver(screen.getByText("target"));

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.querySelector(".MuiTooltip-arrow")).toBeNull();
  });
});
