import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import StatusLabel from "./index";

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

describe("StatusLabel", () => {
  test.each([
    ["error", "Error", "error"],
    ["pending", "Pending", "info"],
    ["success", "Success", "success"],
    ["warning", "Warning", "warning"],
  ] as const)("render_WhenStatus_%s_UsesDefaultTextAndColour", (status, text, color) => {
    renderWithProviders(<StatusLabel status={status} />);

    expect(screen.getByText(text).closest(`.MuiLabel-${color}`)).toBeTruthy();
  });

  test("render_WhenChildrenAndTextGiven_PrefersChildren", () => {
    renderWithProviders(<StatusLabel status="error" text="from text">from children</StatusLabel>);

    expect(screen.getByText("from children")).toBeTruthy();
    expect(screen.queryByText("from text")).toBeNull();
  });
});
