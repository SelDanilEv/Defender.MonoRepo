import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import MenuItem from "./index";

const renderItem = (loading: boolean) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <MemoryRouter>
          <MenuItem to="/home" text="Home" />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  );
};

describe("MenuItem", () => {
  test("render_WhenIdle_LinksToTarget", () => {
    renderItem(false);

    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/home");
  });

  test("render_WhenAppLoading_IsDisabled", () => {
    renderItem(true);

    expect(screen.getByRole("link", { name: "Home" }).getAttribute("aria-disabled")).toBe("true");
  });
});
