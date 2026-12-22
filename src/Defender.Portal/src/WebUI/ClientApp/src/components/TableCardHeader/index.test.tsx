import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import TableCardHeader from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("TableCardHeader", () => {
  test("render_WhenActionsGiven_ShowsTitleAndActions", () => {
    renderWithProviders(<TableCardHeader title="Users" actions={<button type="button">add</button>} />);

    expect(screen.getByText("Users")).toBeTruthy();
    expect(screen.getByRole("button", { name: "add" })).toBeTruthy();
  });

  test("render_WhenSxGiven_StylesHeader", () => {
    const { container } = renderWithProviders(<TableCardHeader title="Users" sx={{ paddingTop: "3px" }} />);

    expect(getComputedStyle(container.querySelector(".MuiCardHeader-root") as Element).paddingTop).toBe("3px");
  });
});
