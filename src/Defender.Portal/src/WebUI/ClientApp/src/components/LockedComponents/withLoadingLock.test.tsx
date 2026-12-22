import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import withLoadingLock from "./withLoadingLock";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

const receivedProps = vi.fn();

const Probe = (props: { disabled?: boolean; name?: string }) => {
  receivedProps(props);
  return null;
};

const LockedProbe = withLoadingLock<React.ComponentProps<typeof Probe>>(Probe);

describe("withLoadingLock", () => {
  test.each([
    [true, false, true],
    [false, true, true],
    [false, false, false],
  ])("render_WhenLoading%sAndDisabled%s_PassesDisabled%s", (loading, disabled, expected) => {
    receivedProps.mockClear();

    renderWithProviders(<LockedProbe name="x" disabled={disabled} isLoading dispatch={vi.fn()} />, loading);

    expect(receivedProps).toHaveBeenLastCalledWith({ name: "x", disabled: expected });
  });
});
