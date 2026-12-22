import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import DetailRow from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("DetailRow", () => {
  test("render_WhenGivenLabelAndValue_ShowsLabelWithColonAndValue", () => {
    renderWithProviders(<DetailRow label="Email" value="a@b.test" />);

    expect(screen.getByText("Email:")).toBeTruthy();
    expect(screen.getByText("a@b.test")).toBeTruthy();
  });
});
