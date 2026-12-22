import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import PageState from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("PageState", () => {
  test("render_WhenLoading_ShowsProgressOnly", () => {
    renderWithProviders(<PageState loading errorMessage="Failed" retryLabel="Retry" onRetry={vi.fn()} />);

    expect(screen.getByRole("progressbar")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("click_WhenFailed_CallsOnRetry", () => {
    const onRetry = vi.fn();
    renderWithProviders(<PageState loading={false} errorMessage="Failed" retryLabel="Retry" onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(screen.getByRole("alert").textContent).toContain("Failed");
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
