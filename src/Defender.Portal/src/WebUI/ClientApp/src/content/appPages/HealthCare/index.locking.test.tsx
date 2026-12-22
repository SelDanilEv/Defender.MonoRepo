import { render, screen } from "@testing-library/react";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import "src/localization/i18n";

import HealthCarePage from "./index";

const api = vi.hoisted(() => ({
  getEvents: vi.fn(),
  getMedicationOptions: vi.fn(),
  getCurrentShare: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  createShare: vi.fn(),
  updateShareStatus: vi.fn(),
}));

vi.mock("src/api/healthCare", () => ({ healthCareApi: api }));

const renderPage = (loading: boolean) => {
  const store = configureStore({
    reducer: { loading: () => ({ loading }), session: () => ({ language: "en" }) },
  });
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <MemoryRouter>
            <HealthCarePage />
          </MemoryRouter>
        </LocalizationProvider>
      </ThemeProvider>
    </Provider>,
  );
};

describe("HealthCarePage mutation lock", () => {
  beforeEach(() => {
    api.getEvents.mockResolvedValue([
      { id: "event-1", type: "Temperature", startedAt: new Date().toISOString(), temperatureCelsius: 37 },
    ]);
    api.getMedicationOptions.mockResolvedValue({ names: [], amounts: [], units: [] });
    api.getCurrentShare.mockResolvedValue(null);
  });

  test.each([
    [true, true],
    [false, false],
  ])("saveAndDelete_WhenLoadingIs%s_DisabledIs%s", async (loading, disabled) => {
    renderPage(loading);

    expect(await screen.findByRole("button", { name: "Delete" })).toHaveProperty("disabled", disabled);
    expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", disabled);
  });
});
