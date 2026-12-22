import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import TablePaginationFooter from "./index";

vi.mock("src/appUtils", () => ({
  default: () => ({ t: (key: string) => key, isMobile: false }),
}));

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

const renderFooter = (summary?: React.ReactNode, disabled?: boolean) =>
  renderWithProviders(
    <TablePaginationFooter
      count={30}
      page={0}
      rowsPerPage={10}
      rowsPerPageOptions={[10, 25]}
      onPageChange={vi.fn()}
      onRowsPerPageChange={vi.fn()}
      summary={summary}
      disabled={disabled}
    />,
  );

describe("TablePaginationFooter", () => {
  test("render_WhenShown_LabelsSelectAndPageButtons", () => {
    renderFooter();

    expect(screen.getByText("table_rows_per_page_label")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: /table_rows_per_page_label/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "next page" })).toBeTruthy();
  });

  test("render_WhenDisabled_DisablesPageButtons", () => {
    renderFooter(undefined, true);

    expect(screen.getByRole("button", { name: "next page" })).toHaveProperty("disabled", true);
  });

  test("render_WhenSummaryGiven_ShowsSummary", () => {
    renderFooter(<span>Total 5</span>);

    expect(screen.getByText("Total 5")).toBeTruthy();
  });
});
