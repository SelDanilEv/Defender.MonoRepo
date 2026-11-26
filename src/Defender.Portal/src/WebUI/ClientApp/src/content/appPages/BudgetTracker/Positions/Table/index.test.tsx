import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";
import { Currency } from "src/models/shared/Currency";
import type { BudgetPosition } from "src/models/budgetTracker/BudgetPositions";

import PositionsTable from ".";

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: false,
    t: (key: string) => key,
  }),
}));

vi.mock("./PositionDialogBody", () => ({
  default: () => null,
}));

vi.mock("src/components/Dialog", () => ({
  default: ({ open, fullScreen }: { open: boolean; fullScreen?: boolean }) => (
    <div
      data-testid="dialog"
      data-open={String(open)}
      data-fullscreen={String(Boolean(fullScreen))}
    />
  ),
}));

const loadingReducer = (state = { loading: false }, _action: unknown) => state;
const sessionReducer = (state = { language: "en" }, _action: unknown) => state;
const walletReducer = (state = { walletNumber: "" }, _action: unknown) => state;

const position = {
  id: "position-id",
  name: "Rent",
  orderPriority: 7,
  tags: ["b", "A", "PLN"],
  currency: Currency.PLN,
} as BudgetPosition;

const renderTable = () => {
  const store = configureStore({
    reducer: {
      loading: loadingReducer,
      session: sessionReducer,
      wallet: walletReducer,
    },
  });

  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <PositionsTable
          positions={[position]}
          applyPagination={vi.fn()}
          pagination={{ page: 0, pageSize: 10, totalCount: 1 } as never}
          refresh={vi.fn()}
        />
      </ThemeProvider>
    </Provider>,
  );
};

describe("PositionsTable", () => {
  it("renders name with priority suffix", () => {
    renderTable();

    expect(screen.getByText("Rent (7)")).toBeTruthy();
  });

  it("renders tags in sorted order", () => {
    renderTable();

    const chipTexts = Array.from(document.querySelectorAll(".MuiChip-label")).map(
      (node) => node.textContent,
    );
    expect(chipTexts).toEqual(["A", "b", "PLN"]);
  });

  it("opens the position editor full screen", () => {
    renderTable();

    fireEvent.click(
      screen.getByRole("button", { name: "budgetTracker:positions_dialog_title" }),
    );

    expect(screen.getByTestId("dialog").getAttribute("data-open")).toBe("true");
    expect(screen.getByTestId("dialog").getAttribute("data-fullscreen")).toBe("true");
  });
});
