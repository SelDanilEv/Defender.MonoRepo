import { Button } from "@mui/material";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import "src/localization/i18n";

import GarageTable from "./GarageTable";

const setViewport = (width: number) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((media: string) => ({
      matches: width < 1200,
      media,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn().mockReturnValue(false),
    })),
  });
};

const renderTable = () => render(
  <ThemeProvider>
    <GarageTable
      ariaLabel="Vehicles"
      headers={["Vehicle", "Status", "Actions"]}
      rows={[{
        id: "vehicle-1",
        cells: [
          <span key="name">Long vehicle name for wrapping without clipping</span>,
          <span key="status">Active</span>,
          <Button key="edit" aria-label="Edit vehicle">Edit</Button>,
        ],
      }]}
    />
  </ThemeProvider>,
);

describe("GarageTable responsive presentation", () => {
  beforeEach(() => setViewport(390));

  test("mobile_WhenRowsExist_ShowsLabeledCardsWithReachableActions", () => {
    renderTable();

    const list = screen.getByRole("list", { name: "Vehicles" });
    expect(within(list).getByText("Vehicle")).toBeTruthy();
    expect(within(list).getByText("Status")).toBeTruthy();
    const action = within(list).getByRole("button", { name: "Edit vehicle" });
    expect(getComputedStyle(action).minHeight).toBe("44px");
    expect(getComputedStyle(action).minWidth).toBe("44px");
    expect(screen.queryByRole("table", { name: "Vehicles" })).toBeNull();

    const longValue = within(list).getByText("Long vehicle name for wrapping without clipping");
    expect(getComputedStyle(longValue.closest("dd") as HTMLElement).overflowWrap).toBe("anywhere");
  });

  test("desktop_WhenRowsExist_PreservesSemanticTable", () => {
    setViewport(1366);
    renderTable();

    expect(screen.getByRole("table", { name: "Vehicles" })).toBeTruthy();
    const header = screen.getByRole("columnheader", { name: "Vehicle" });
    expect(getComputedStyle(header).overflowWrap).toBe("break-word");
    const action = screen.getByRole("button", { name: "Edit vehicle" });
    expect(getComputedStyle(action).minHeight).toBe("44px");
    expect(getComputedStyle(action).minWidth).toBe("44px");
    expect(screen.queryByRole("list", { name: "Vehicles" })).toBeNull();
  });
});
