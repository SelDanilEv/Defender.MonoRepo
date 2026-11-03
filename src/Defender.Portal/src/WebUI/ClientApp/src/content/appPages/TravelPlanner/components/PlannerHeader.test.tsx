import { render, screen } from "@testing-library/react";
import "src/localization/i18n";
import ThemeProvider from "src/theme/ThemeProvider";
import { PlannerHeader } from "./PlannerHeader";

describe("PlannerHeader", () => {
  test("render_WhenMobileTripFactsAreLong_ShowsFullWrappingValues", () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 375 });

    try {
      const tripDates = "December 10, 2026 to January 8, 2027";
      render(
        <ThemeProvider>
          <PlannerHeader
            tripDates={tripDates}
            distanceKm={2852}
            transitHours={8}
            mapVisible
            onBack={vi.fn()}
            onToggleMap={vi.fn()}
          />
        </ThemeProvider>,
      );

      const dateFact = screen.getByText(tripDates, { exact: true });
      const totalFact = screen.getByText("2852 km, 8 h in transit", { exact: true });

      expect(dateFact.className).not.toContain("MuiTypography-noWrap");
      expect(totalFact.className).not.toContain("MuiTypography-noWrap");
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
    }
  });
});
