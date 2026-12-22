import { MemoryRouter, Route, Routes } from "react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import { Currency, HistoryType } from "src/models/myGarage/CarModels";
import "src/localization/i18n";
import LoadingStoreProvider from "./testing/LoadingStoreProvider";

import HistoryPage from "./History";

const api = vi.hoisted(() => ({
  getVehicle: vi.fn(),
  getMaintenanceItems: vi.fn(),
  getHistory: vi.fn(),
  createHistory: vi.fn(),
  updateHistory: vi.fn(),
  deleteHistory: vi.fn(),
}));

vi.mock("src/api/myGarage", () => api);

describe("My Garage history page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getVehicle.mockResolvedValue({
      vehicle: { id: "vehicle-1", displayName: "Daily", make: "Ford", model: "Focus", year: 2020, plate: "ABC", vin: null, archived: false, currentOdometerKm: 10000, version: 1, createdAtUtc: "2026-01-01T00:00:00Z", updatedAtUtc: "2026-01-01T00:00:00Z" },
      maintenanceItems: [{ id: "maint-1", vehicleId: "vehicle-1", name: "Oil", intervalMonths: 12, intervalThousandKm: null, lastDate: null, lastOdometerKm: null, nextDate: null, nextOdometerKm: null, status: "NotStarted" }],
      insurancePolicies: [],
    });
    api.getMaintenanceItems.mockResolvedValue([{ id: "maint-1", vehicleId: "vehicle-1", name: "Oil", intervalMonths: 12, intervalThousandKm: null, lastDate: null, lastOdometerKm: null, nextDate: null, nextOdometerKm: null, status: "NotStarted" }]);
    api.getHistory.mockResolvedValue({
      items: [{ id: "history-1", vehicleId: "vehicle-1", date: "2026-01-02", odometerKm: 10000, type: HistoryType.Repair, title: "Brake repair", notes: null, linkedMaintenanceItemIds: ["maint-1"], costAmountMinor: 1234, costCurrency: Currency.PLN }],
      totalItemsCount: 1,
      currentPage: 0,
      pageSize: 25,
      totalPagesCount: 1,
    });
  });

  test("history_WhenLoaded_ShowsLinkedMaintenanceAndMinorCost", async () => {
    render(
      <LoadingStoreProvider><ThemeProvider>
        <MemoryRouter initialEntries={["/my-garage/vehicles/vehicle-1/history"]}>
          <Routes>
            <Route path="/my-garage/vehicles/:vehicleId/history" element={<HistoryPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider></LoadingStoreProvider>,
    );

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    expect(screen.getByText("Oil")).toBeTruthy();
    expect(screen.getByText(/12.34 zł/)).toBeTruthy();
  });

  test("history_WhenCreatingAccident_SubmitsNamedTypeAndExistingFields", async () => {
    render(
      <LoadingStoreProvider><ThemeProvider>
        <MemoryRouter initialEntries={["/my-garage/vehicles/vehicle-1/history"]}>
          <Routes>
            <Route path="/my-garage/vehicles/:vehicleId/history" element={<HistoryPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider></LoadingStoreProvider>,
    );

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Add record" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Date/), { target: { value: "2026-09-14" } });
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Odometer" }), { target: { value: "123456" } });
    fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "Type" }));
    fireEvent.click(await screen.findByRole("option", { name: "Accident" }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Title" }), { target: { value: "Accident repair" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Notes" }), { target: { value: "Front bumper" } });
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Amount" }), { target: { value: "87.65" } });
    fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "Currency" }));
    fireEvent.click(await screen.findByRole("option", { name: Currency.PLN }));
    fireEvent.click(within(dialog).getByLabelText("Oil"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.createHistory).toHaveBeenCalledWith("vehicle-1", expect.objectContaining({
      date: "2026-09-14",
      odometerKm: 123456,
      type: "Accident",
      title: "Accident repair",
      notes: "Front bumper",
      linkedMaintenanceItemIds: ["maint-1"],
      costAmountMinor: 8765,
      costCurrency: Currency.PLN,
    }), null));
  });

  test("history_WhenEditingAccident_SubmitsNamedTypeAndFiltersByAccident", async () => {
    const accident = {
      id: "history-accident",
      vehicleId: "vehicle-1",
      date: "2026-01-02",
      odometerKm: 10000,
      type: HistoryType.Accident,
      title: "Accident repair",
      notes: "Front bumper",
      linkedMaintenanceItemIds: ["maint-1"],
      costAmountMinor: 1234,
      costCurrency: Currency.PLN,
    };
    api.getHistory.mockResolvedValue({
      items: [accident, { ...accident, id: "history-repair", type: HistoryType.Repair, title: "Brake repair" }],
      totalItemsCount: 2,
      currentPage: 0,
      pageSize: 25,
      totalPagesCount: 1,
    });

    render(
      <LoadingStoreProvider><ThemeProvider>
        <MemoryRouter initialEntries={["/my-garage/vehicles/vehicle-1/history"]}>
          <Routes>
            <Route path="/my-garage/vehicles/:vehicleId/history" element={<HistoryPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider></LoadingStoreProvider>,
    );

    await waitFor(() => expect(screen.getByText("Accident repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Edit history record: Accident repair" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Accident")).toBeTruthy();
    expect((within(dialog).getByLabelText(/Date/) as HTMLInputElement).value).toBe("2026-01-02");
    expect((within(dialog).getByRole("spinbutton", { name: "Odometer" }) as HTMLInputElement).value).toBe("10000");
    expect((within(dialog).getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement).value).toBe("Front bumper");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.updateHistory).toHaveBeenCalledWith("vehicle-1", "history-accident", expect.objectContaining({
      date: "2026-01-02",
      odometerKm: 10000,
      type: "Accident",
      title: "Accident repair",
      notes: "Front bumper",
      linkedMaintenanceItemIds: ["maint-1"],
      costAmountMinor: 1234,
      costCurrency: Currency.PLN,
    }), null));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Type" }));
    fireEvent.click(await screen.findByRole("option", { name: "Accident" }));
    await waitFor(() => {
      expect(screen.getByText("Accident repair")).toBeTruthy();
      expect(screen.queryByText("Brake repair")).toBeNull();
    });
  });
});
