import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import "src/localization/i18n";
import type { TravelCalendar } from "src/api/travelCalendar";

import TravelCalendarPage from "./TravelCalendarPage";

const state = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock("./hooks/useTravelCalendar", () => ({ useTravelCalendar: () => state.current }));

const calendar: TravelCalendar = {
  id: "calendar-1",
  version: 1,
  baseCity: "Warsaw",
  currency: "PLN",
  theme: "Light",
  vehicle: { name: "Car", fuelConsumptionLitersPer100Km: 7, fuelPricePlnPerLiter: 6 },
  holidays: [],
  events: [],
  packingItems: [{ id: "pack-1", text: "Passport", isChecked: false, order: 0 }],
  summary: { overnightTripCount: 0, hotelTotalPln: 0, transportTotalPln: 0, otherTotalPln: 0, grandTotalPln: 0, details: [] },
  updatedAtUtc: "2026-01-01T00:00:00Z",
};

const addTrip = vi.fn();

const renderPage = (loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <TravelCalendarPage />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  );
};

const openTripDialog = () => {
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: /add place/i }));
  return within(screen.getByRole("dialog"));
};

describe("TravelCalendarPage", () => {
  beforeEach(() => {
    addTrip.mockReset();
    state.current = {
      calendar,
      loading: false,
      mutating: false,
      activeEvent: null,
      draftEvent: null,
      ensureMonths: vi.fn(),
      addTrip,
    };
  });

  test.each([true, false])("packingControls_WhenLoadingIs%s_MatchDisabledState", (loading) => {
    renderPage(loading);

    for (const control of [
      screen.getByRole("checkbox"),
      screen.getByRole("button", { name: "Remove item" }),
      screen.getByRole("button", { name: "Add item" }),
    ]) {
      expect(control.matches(":disabled, .Mui-disabled")).toBe(loading);
    }
  });

  test("tripDialog_WhenTitleIsBlank_DisablesSubmit", () => {
    const dialog = openTripDialog();

    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "   " } });

    expect(dialog.getByRole("button", { name: /^add/i })).toHaveProperty("disabled", true);
  });

  test("tripDialog_WhenSubmitted_AddsTripWithTitleAndCloses", async () => {
    addTrip.mockResolvedValue({});
    const dialog = openTripDialog();

    fireEvent.change(dialog.getByRole("textbox"), { target: { value: " Gdansk " } });
    fireEvent.click(dialog.getByRole("button", { name: /^add/i }));

    expect(addTrip).toHaveBeenCalledWith(" Gdansk ");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("tripDialog_WhenAddFails_StaysOpenWithTitle", async () => {
    addTrip.mockResolvedValue(null);
    const dialog = openTripDialog();

    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "Gdansk" } });
    fireEvent.click(dialog.getByRole("button", { name: /^add/i }));

    await waitFor(() => expect(addTrip).toHaveBeenCalledTimes(1));
    expect(dialog.getByRole("textbox")).toHaveProperty("value", "Gdansk");
  });
});
