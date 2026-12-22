import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import RefreshButton from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("RefreshButton", () => {
  test("click_WhenIdle_CallsOnClick", () => {
    const onClick = vi.fn();
    renderWithProviders(<RefreshButton aria-label="Refresh" onClick={onClick} />);

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test("render_WhenAppLoading_IsDisabled", () => {
    renderWithProviders(<RefreshButton aria-label="Refresh" onClick={vi.fn()} />, true);

    expect(screen.getByRole("button", { name: "Refresh" })).toHaveProperty("disabled", true);
  });

  test("render_WhenDisabled_IsDisabled", () => {
    renderWithProviders(<RefreshButton aria-label="Refresh" onClick={vi.fn()} disabled />);

    expect(screen.getByRole("button", { name: "Refresh" })).toHaveProperty("disabled", true);
  });
});
