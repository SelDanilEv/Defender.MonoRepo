import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import SectionDivider from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("SectionDivider", () => {
  test.each(["none", "top", "block"] as const)("render_WhenSpacingIs_%s_ShowsSeparator", (spacing) => {
    renderWithProviders(<SectionDivider spacing={spacing} />);

    expect(screen.getByRole("separator")).toBeTruthy();
  });
});
