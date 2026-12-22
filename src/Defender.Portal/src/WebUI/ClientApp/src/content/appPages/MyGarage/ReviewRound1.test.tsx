import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import { Currency, HistoryType, InsuranceStatus, MaintenanceStatus } from "src/models/myGarage/CarModels";
import i18n from "src/localization/i18n";
import LoadingStoreProvider from "./testing/LoadingStoreProvider";

import MaintenancePage from "./Maintenance";
import VehicleOverviewPage from "./VehicleOverview";
import VehiclesPage from "./Vehicles";
import HistoryPage from "./History";
import InsurancePage from "./Insurance";

const api = vi.hoisted(() => ({
  getVehicles: vi.fn(),
  createVehicle: vi.fn(),
  updateVehicle: vi.fn(),
  archiveVehicle: vi.fn(),
  unarchiveVehicle: vi.fn(),
  getVehicle: vi.fn(),
  getMaintenanceItems: vi.fn(),
  createMaintenanceItem: vi.fn(),
  updateMaintenanceItem: vi.fn(),
  deleteMaintenanceItem: vi.fn(),
  getHistory: vi.fn(),
  createHistory: vi.fn(),
  updateHistory: vi.fn(),
  deleteHistory: vi.fn(),
  getInsurancePolicies: vi.fn(),
  createInsurancePolicy: vi.fn(),
  updateInsurancePolicy: vi.fn(),
  deleteInsurancePolicy: vi.fn(),
}));

vi.mock("src/api/myGarage", () => api);
vi.mock("src/appUtils", () => ({
  default: () => ({
    t: (key: string) => i18n.t(key),
    isMobile: true,
    isLargeScreen: false,
    searchParams: new URLSearchParams(),
    react: {},
  }),
}));

const vehicle = {
  id: "vehicle-1",
  displayName: "Daily",
  make: "Ford",
  model: "Focus",
  year: 2020,
  plate: "ABC",
  vin: null,
  archived: false,
  currentOdometerKm: 50_000,
  version: 1,
  createdAtUtc: "2026-01-01T00:00:00Z",
  updatedAtUtc: "2026-01-01T00:00:00Z",
};

const maintenance = {
  id: "maintenance-1",
  vehicleId: "vehicle-1",
  name: "Oil",
  intervalMonths: 12,
  intervalThousandKm: null,
  manualBaselineDate: "2025-01-01",
  manualBaselineOdometerKm: 40_000,
  lastDate: "2026-01-01",
  lastOdometerKm: 50_000,
  nextDate: "2027-01-01",
  nextOdometerKm: null,
  status: MaintenanceStatus.Upcoming,
  hasLinkedHistory: true,
};

const historyPage = {
  items: [{
    id: "history-1",
    vehicleId: "vehicle-1",
    date: "2026-01-02",
    odometerKm: 50_000,
    type: HistoryType.Repair,
    title: "Brake repair",
    notes: null,
    linkedMaintenanceItemIds: [maintenance.id],
    costAmountMinor: 1234,
    costCurrency: Currency.PLN,
  }],
  totalItemsCount: 1,
  currentPage: 0,
  pageSize: 25,
  totalPagesCount: 1,
};

const detail = {
  vehicle,
  maintenanceItems: [
    maintenance,
    { ...maintenance, id: "maintenance-2", name: "Brakes", status: MaintenanceStatus.Overdue, hasLinkedHistory: false },
    { ...maintenance, id: "maintenance-3", name: "Tires", status: MaintenanceStatus.DueSoon, hasLinkedHistory: false },
    { ...maintenance, id: "maintenance-4", name: "Inspection", status: MaintenanceStatus.NotStarted, hasLinkedHistory: false },
  ],
  insurancePolicies: [],
};

const vehiclePage = (items: Array<Record<string, unknown>>) => ({
  items,
  totalItemsCount: items.length,
  currentPage: 0,
  pageSize: 25,
  totalPagesCount: 1,
});

const loadingReducer = (state = { loading: false }) => state;

const renderRoute = (path: string, element: React.ReactNode) => render(
  <Provider store={configureStore({ reducer: { loading: loadingReducer } })}>
    <LoadingStoreProvider><ThemeProvider>
      <MemoryRouter initialEntries={[path.replace(":vehicleId", "vehicle-1")]}>
        <Routes><Route path={path} element={element} /></Routes>
      </MemoryRouter>
    </ThemeProvider></LoadingStoreProvider>
  </Provider>,
);

describe("My Garage review round 1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getVehicle.mockResolvedValue(detail);
    api.getHistory.mockResolvedValue(historyPage);
    api.getVehicles.mockResolvedValue(vehiclePage([{ ...vehicle, maintenanceCounts: { overdue: 1, dueSoon: 1, upcoming: 1, notStarted: 1 }, insuranceStatus: InsuranceStatus.Active }]));
    api.createVehicle.mockResolvedValue(vehicle);
    api.updateVehicle.mockResolvedValue(vehicle);
    api.archiveVehicle.mockResolvedValue(vehicle);
    api.unarchiveVehicle.mockResolvedValue(vehicle);
    api.createMaintenanceItem.mockResolvedValue(maintenance);
    api.updateMaintenanceItem.mockResolvedValue(maintenance);
    api.createHistory.mockResolvedValue(historyPage.items[0]);
    api.updateHistory.mockResolvedValue(historyPage.items[0]);
    api.deleteHistory.mockResolvedValue(undefined);
    api.getInsurancePolicies.mockResolvedValue([]);
    api.createInsurancePolicy.mockResolvedValue({ id: "policy-1" });
    api.updateInsurancePolicy.mockResolvedValue({ id: "policy-1" });
  });

  test("maintenance_WhenLinkedEditSaves_PreservesManualBaselineInsteadOfEffectiveHistoryBaseline", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/maintenance", <MaintenancePage />);

    await waitFor(() => expect(screen.getByText("Oil")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Edit maintenance item: Oil/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.updateMaintenanceItem).toHaveBeenCalled());
    expect(api.updateMaintenanceItem.mock.calls[0][2]).toEqual(expect.objectContaining({
      manualBaselineDate: "2025-01-01",
      manualBaselineOdometerKm: 40_000,
    }));
    expect(api.updateMaintenanceItem.mock.calls[0][2]).not.toHaveProperty("lastDate");
  });

  test("maintenance_WhenServerReportsAllStatusesAndReference_ShowsStatusColumnAndDisablesDelete", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/maintenance", <MaintenancePage />);

    await waitFor(() => expect(screen.getByText("Oil")).toBeTruthy());
    expect(screen.getByText("Status")).toBeTruthy();
    expect(screen.getByText(/Not started/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /Delete maintenance item: Oil/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  test("maintenance_WhenNextOdometerIsMissing_RendersPlaceholder", async () => {
    api.getVehicle.mockResolvedValue({
      ...detail,
      maintenanceItems: [{ ...maintenance, nextOdometerKm: undefined }],
    });

    renderRoute("/my-garage/vehicles/:vehicleId/maintenance", <MaintenancePage />);

    await waitFor(() => expect(screen.getByText("Oil")).toBeTruthy());
    const row = screen.getAllByRole("row").find((candidate) => candidate.textContent?.includes("Oil"));
    expect(row).toBeTruthy();
    const nextDateCell = within(row!).getAllByRole("cell")[4];
    expect(nextDateCell.textContent?.trim()).toBe("1/1/2027");
    expect(nextDateCell.textContent ?? "").not.toMatch(/NaN|undefined/);
  });

  test("maintenance_WhenCreatingWithoutBaseline_SendsBlankManualBaseline", async () => {
    api.createMaintenanceItem.mockResolvedValue(maintenance);
    api.deleteMaintenanceItem.mockResolvedValue(undefined);
    renderRoute("/my-garage/vehicles/:vehicleId/maintenance", <MaintenancePage />);

    await waitFor(() => expect(screen.getByText("Oil")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Add maintenance item" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Filter" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Interval, months" }), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.createMaintenanceItem).toHaveBeenCalledWith("vehicle-1", expect.objectContaining({
      name: "Filter",
      intervalMonths: 12,
      manualBaselineDate: null,
      manualBaselineOdometerKm: null,
    }), null));
  });

  test("maintenance_WhenUnlinkedItemIsConfirmed_DeletesThroughBff", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/maintenance", <MaintenancePage />);

    await waitFor(() => expect(screen.getByText("Brakes")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Delete maintenance item: Brakes/i }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete maintenance item" }));
    await waitFor(() => expect(api.deleteMaintenanceItem).toHaveBeenCalledWith("vehicle-1", "maintenance-2", null));
  });

  test("overview_WhenLoaded_ShowsEveryServerMaintenanceStatusCount", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId", <VehicleOverviewPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    expect(screen.getAllByText("Upcoming").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not started").length).toBeGreaterThan(0);
  });

  test("overview_WhenCurrentOdometerIsMissing_RendersPlaceholder", async () => {
    api.getVehicle.mockResolvedValue({ ...detail, vehicle: { ...vehicle, currentOdometerKm: undefined } });

    renderRoute("/my-garage/vehicles/:vehicleId", <VehicleOverviewPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    const currentOdometerLabel = screen.getByText("Current odometer");
    expect(currentOdometerLabel.parentElement).toBeTruthy();
    expect(within(currentOdometerLabel.parentElement!).getByText("-")).toBeTruthy();
  });

  test("overview_WhenLoaded_StretchesAllSixSummaryCards", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId", <VehicleOverviewPage />);

    const odometerCard = (await screen.findByText("Current odometer")).closest(".MuiCard-root");
    const summaryGrid = odometerCard?.parentElement?.parentElement;
    const cards = summaryGrid?.querySelectorAll(".MuiCard-root") ?? [];

    expect(cards).toHaveLength(6);
    expect(Array.from(cards, (card) => getComputedStyle(card).height)).toEqual(Array(6).fill("100%"));
  });

  test("overview_WhenVehicleIsMissing_ShowsLocalizedNotFoundState", async () => {
    api.getVehicle.mockRejectedValue({ status: 404, code: "CAR_VEHICLE_NOT_FOUND" });
    api.getHistory.mockRejectedValue({ status: 404, code: "CAR_VEHICLE_NOT_FOUND" });
    renderRoute("/my-garage/vehicles/:vehicleId", <VehicleOverviewPage />);

    await waitFor(() => expect(screen.getByText("Vehicle was not found.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  test("vehicles_WhenLoaded_PreservesAllStatusCountsAndMobileVehicleDetails", async () => {
    renderRoute("/my-garage/vehicles", <VehiclesPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    expect(screen.getByText("Ford")).toBeTruthy();
    expect(screen.getByText("Focus")).toBeTruthy();
    expect(screen.getByText(/Not started: 1/)).toBeTruthy();
    expect(screen.getByText("Status")).toBeTruthy();
  });

  test("vehicles_WhenCurrentOdometerIsMissing_RendersPlaceholder", async () => {
    api.getVehicles.mockResolvedValue(vehiclePage([{
      ...vehicle,
      currentOdometerKm: undefined,
      maintenanceCounts: { overdue: 0, dueSoon: 0, upcoming: 0, notStarted: 0 },
      insuranceStatus: null,
    }]));

    renderRoute("/my-garage/vehicles", <VehiclesPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    const row = screen.getAllByRole("row").find((candidate) => candidate.textContent?.includes("Daily"));
    expect(row).toBeTruthy();
    expect(within(row!).getAllByRole("cell")[3].textContent?.trim()).toBe("-");
  });

  test("vehicles_WhenPageChanges_RequestsTheSelectedPage", async () => {
    api.getVehicles.mockResolvedValue({
      items: [{ ...vehicle, maintenanceCounts: { overdue: 0, dueSoon: 0, upcoming: 0, notStarted: 0 }, insuranceStatus: null }],
      totalItemsCount: 30,
      currentPage: 0,
      pageSize: 25,
      totalPagesCount: 2,
    });
    renderRoute("/my-garage/vehicles", <VehiclesPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    await waitFor(() => expect(api.getVehicles).toHaveBeenCalledWith(false, 1, 25, null, expect.anything()));
  });

  test("vehicles_WhenCreateEditArchiveActionsRun_UsesVehicleMutationEndpointsAndConfirmation", async () => {
    api.createVehicle.mockResolvedValue(vehicle);
    api.updateVehicle.mockResolvedValue(vehicle);
    api.archiveVehicle.mockResolvedValue({ ...vehicle, archived: true });
    renderRoute("/my-garage/vehicles", <VehiclesPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Add vehicle" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Display name" }), { target: { value: "Second" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Make" }), { target: { value: "Ford" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Model" }), { target: { value: "Focus" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Plate" }), { target: { value: "XYZ" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.createVehicle).toHaveBeenCalledWith(expect.objectContaining({ displayName: "Second" }), null));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Edit vehicle: Daily" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Display name" }), { target: { value: "Daily updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateVehicle).toHaveBeenCalledWith(vehicle.id, expect.objectContaining({ displayName: "Daily updated" }), null));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Archive vehicle: Daily" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Daily")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Archive vehicle" }));
    await waitFor(() => expect(api.archiveVehicle).toHaveBeenCalledWith(vehicle.id, null));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("vehicles_WhenUpdateIsPending_DisablesConflictingControls", async () => {
    let resolveUpdate: (value: typeof vehicle) => void = () => undefined;
    api.updateVehicle.mockReturnValue(new Promise<typeof vehicle>((resolve) => { resolveUpdate = resolve; }));
    renderRoute("/my-garage/vehicles", <VehiclesPage />);

    await waitFor(() => expect(screen.getByText("Daily")).toBeTruthy());
    const editButton = screen.getAllByRole("button").find((button) => button.getAttribute("aria-label") === "Edit vehicle: Daily");
    fireEvent.click(editButton!);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateVehicle).toHaveBeenCalled());
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    const underlyingEditButton = screen.getAllByRole("button", { hidden: true }).find((button) => button.getAttribute("aria-label") === "Edit vehicle: Daily");
    expect((underlyingEditButton as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      resolveUpdate(vehicle);
      await Promise.resolve();
    });
  });

  test("history_WhenDialogOpens_UsesAccessibleLinkGroupAndRowsPerPageLabel", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "Rows per page:" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Add record/i }));
    expect(screen.getByRole("group", { name: "Linked maintenance" })).toBeTruthy();
    expect(screen.getByText("Select maintenance items linked to this history record.")).toBeTruthy();
  });

  test("history_WhenDialogOpens_LabelsTypeAndCurrencySelects", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Add record/i }));
    expect(screen.getByRole("combobox", { name: "Type" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Currency" })).toBeTruthy();
  });

  test("history_WhenFilterSelectRenders_HasExactAccessibleName", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    expect(screen.getByRole("combobox", { name: "Type" })).toBeTruthy();
  });

  test.each([HistoryType.Repair, HistoryType.Tire])("history_WhenCreatingCostless%s_SendsNullCostPair", async (type) => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Add record/i }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Odometer" }), { target: { value: "51000" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Title" }), { target: { value: `${type} without cost` } });
    fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "Type" }));
    fireEvent.click(await screen.findByRole("option", { name: type }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.createHistory).toHaveBeenCalledWith("vehicle-1", expect.objectContaining({
      type,
      costAmountMinor: null,
      costCurrency: null,
    }), null));
  });

  test.each([
    [HistoryType.Repair, undefined, undefined, ""],
    [HistoryType.Tire, null, null, ""],
    [HistoryType.Repair, 0, Currency.PLN, "0.00 zł"],
  ] as const)("history_WhenDisplaying%sCost_IsSafe", async (type, costAmountMinor, costCurrency, expectedCost) => {
    const record = {
      ...historyPage.items[0],
      id: `history-${type}-${String(costAmountMinor)}`,
      type,
      title: `${type} cost state`,
      costAmountMinor,
      costCurrency,
    };
    api.getHistory.mockResolvedValue({ ...historyPage, items: [record] });
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText(`${type} cost state`)).toBeTruthy());
    const row = screen.getAllByRole("row").find((candidate) => candidate.textContent?.includes(`${type} cost state`));
    expect(row).toBeTruthy();
    const costCell = within(row!).getAllByRole("cell")[4];
    expect(costCell.textContent?.trim()).toBe(expectedCost);
    expect(costCell.textContent ?? "").not.toMatch(/NaN|undefined/);
  });

  test.each([HistoryType.Repair, HistoryType.Tire])("history_WhenEditingCostless%s_LoadsBlankCostFields", async (type) => {
    const record = {
      ...historyPage.items[0],
      id: `history-edit-${type}`,
      type,
      title: `${type} costless edit`,
      costAmountMinor: undefined,
      costCurrency: undefined,
    };
    api.getHistory.mockResolvedValue({ ...historyPage, items: [record] });
    api.updateHistory.mockResolvedValue(record);
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText(`${type} costless edit`)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: `Edit history record: ${type} costless edit` }));
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByRole("spinbutton", { name: "Amount" }) as HTMLInputElement).value).toBe("");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.updateHistory).toHaveBeenCalledWith("vehicle-1", record.id, expect.objectContaining({
      costAmountMinor: null,
      costCurrency: null,
    }), null));
  });

  test("history_WhenCreatingZeroCost_SendsZeroMinorAndCurrency", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Add record/i }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Odometer" }), { target: { value: "51000" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Title" }), { target: { value: "Zero cost repair" } });
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Amount" }), { target: { value: "0" } });
    fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: "Currency" }));
    fireEvent.click(await screen.findByRole("option", { name: Currency.PLN }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.createHistory).toHaveBeenCalledWith("vehicle-1", expect.objectContaining({
      costAmountMinor: 0,
      costCurrency: Currency.PLN,
    }), null));
  });

  test("history_WhenPageSizeChanges_RequestsTheSelectedPageSize", async () => {
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Rows per page:" }));
    fireEvent.click(await screen.findByRole("option", { name: "50" }));
    await waitFor(() => expect(api.getHistory).toHaveBeenCalledWith("vehicle-1", 0, 50, null, expect.anything()));
  });

  test("history_WhenUpdateConflicts_ShowsServerConflictAndReloads", async () => {
    api.updateHistory.mockRejectedValue({ status: 409, code: "CAR_CONCURRENCY_CONFLICT" });
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Edit history record: Brake repair" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("The record changed elsewhere. Reload and try again.")).toBeTruthy());
    expect(api.getVehicle.mock.calls.length).toBeGreaterThan(1);
  });

  test("history_WhenUpdateIsPending_DisablesDialogControls", async () => {
    let resolveUpdate: (value: typeof historyPage.items[0]) => void = () => undefined;
    api.updateHistory.mockReturnValue(new Promise<typeof historyPage.items[0]>((resolve) => { resolveUpdate = resolve; }));
    renderRoute("/my-garage/vehicles/:vehicleId/history", <HistoryPage />);

    await waitFor(() => expect(screen.getByText("Brake repair")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Edit history record: Brake repair" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateHistory).toHaveBeenCalled());
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("spinbutton", { name: "Odometer" }) as HTMLInputElement).disabled).toBe(true);
    await act(async () => {
      resolveUpdate(historyPage.items[0]);
      await Promise.resolve();
    });
  });

  test("insurance_WhenCreateRuns_UsesCreateEndpoint", async () => {
    const policy = {
      id: "policy-1",
      vehicleId: "vehicle-1",
      provider: "Safe Cover",
      policyNumber: "P-1",
      coverageType: "OC",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      notes: null,
      status: InsuranceStatus.Active,
    };
    api.getInsurancePolicies.mockResolvedValue([policy]);
    api.createInsurancePolicy.mockResolvedValue(policy);
    api.updateInsurancePolicy.mockResolvedValue(policy);
    renderRoute("/my-garage/vehicles/:vehicleId/insurance", <InsurancePage />);

    await waitFor(() => expect(screen.getByText("Safe Cover")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Add insurance policy" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Provider" }), { target: { value: "New Cover" } });
    const insuranceDateInputs = screen.getByRole("dialog").querySelectorAll('input[type="date"]');
    fireEvent.change(insuranceDateInputs[0], { target: { value: "2026-01-01" } });
    fireEvent.change(insuranceDateInputs[1], { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.createInsurancePolicy).toHaveBeenCalledWith("vehicle-1", expect.objectContaining({ provider: "New Cover" }), null));
  });

  test("insurance_WhenExistingPolicyIsEdited_UsesUpdateEndpoint", async () => {
    const policy = {
      id: "policy-1",
      vehicleId: "vehicle-1",
      provider: "Safe Cover",
      policyNumber: "P-1",
      coverageType: "OC",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      notes: null,
      status: InsuranceStatus.Active,
    };
    api.getInsurancePolicies.mockResolvedValue([policy]);
    api.updateInsurancePolicy.mockResolvedValue(policy);
    renderRoute("/my-garage/vehicles/:vehicleId/insurance", <InsurancePage />);

    await waitFor(() => expect(screen.getByText("Safe Cover")).toBeTruthy());
    const editButton = screen.getAllByRole("button").find((button) => button.getAttribute("aria-label") === "Edit insurance policy: Safe Cover");
    fireEvent.click(editButton!);
    fireEvent.change(screen.getByRole("textbox", { name: "Provider" }), { target: { value: "Updated Cover" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateInsurancePolicy).toHaveBeenCalledWith("vehicle-1", "policy-1", expect.objectContaining({ provider: "Updated Cover" }), null));
  });

  test("insurance_WhenDeleteIsConfirmed_DeletesThroughBff", async () => {
    const policy = {
      id: "policy-1",
      vehicleId: "vehicle-1",
      provider: "Safe Cover",
      policyNumber: "P-1",
      coverageType: "OC",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      notes: null,
      status: InsuranceStatus.Active,
    };
    api.getInsurancePolicies.mockResolvedValue([policy]);
    api.deleteInsurancePolicy.mockResolvedValue(undefined);
    renderRoute("/my-garage/vehicles/:vehicleId/insurance", <InsurancePage />);

    await waitFor(() => expect(screen.getByText("Safe Cover")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Delete insurance policy: Safe Cover" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete insurance policy" }));
    await waitFor(() => expect(api.deleteInsurancePolicy).toHaveBeenCalledWith("vehicle-1", "policy-1", null));
  });

  test("insurance_WhenUpdateConflicts_ShowsLocalizedConflict", async () => {
    const policy = {
      id: "policy-1",
      vehicleId: "vehicle-1",
      provider: "Safe Cover",
      policyNumber: null,
      coverageType: null,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      notes: null,
      status: InsuranceStatus.Active,
    };
    api.getInsurancePolicies.mockResolvedValue([policy]);
    api.updateInsurancePolicy.mockRejectedValue({ status: 409, code: "CAR_CONCURRENCY_CONFLICT" });
    renderRoute("/my-garage/vehicles/:vehicleId/insurance", <InsurancePage />);

    await waitFor(() => expect(screen.getByText("Safe Cover")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Edit insurance policy: Safe Cover" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("The record changed elsewhere. Reload and try again.")).toBeTruthy());
  });
});
