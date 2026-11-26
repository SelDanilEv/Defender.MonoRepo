import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import ExpensesTable from ".";

vi.mock("src/appUtils", () => ({
  default: () => ({ isMobile: false, t: (key: string) => key }),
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

vi.mock("../ExpenseDialog", () => ({ default: () => null }));

const renderTable = () => {
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
    },
  });
  const theme = createTheme({
    colors: { warning: { lighter: "#fff3e0" }, error: { lighter: "#ffebee" } },
  } as never);

  return render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <ExpensesTable
          expenses={[]}
          pagination={{ totalItemsCount: 0 } as never}
          applyPagination={vi.fn()}
          refresh={vi.fn()}
        />
      </ThemeProvider>
    </Provider>,
  );
};

describe("ExpensesTable dialog", () => {
  it("opens the expense editor full screen", () => {
    renderTable();

    fireEvent.click(
      screen.getByRole("button", {
        name: "budgetTracker:regular_expenses_dialog_title",
      }),
    );

    expect(screen.getByTestId("dialog").getAttribute("data-open")).toBe("true");
    expect(screen.getByTestId("dialog").getAttribute("data-fullscreen")).toBe("true");
  });
});
