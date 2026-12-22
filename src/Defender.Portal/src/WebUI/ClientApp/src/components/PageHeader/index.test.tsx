import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import PageHeader from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("PageHeader", () => {
  test("render_WhenHeadingLevelOmitted_UsesLevelOne", () => {
    renderWithProviders(<PageHeader title="History" />);

    expect(screen.getByRole("heading", { level: 1, name: "History" })).toBeTruthy();
  });

  test("render_WhenCentredWithLevelFour_ShowsSubtitle", () => {
    renderWithProviders(<PageHeader title="Advisor" subtitle="Pick food" align="center" headingLevel={4} />);

    expect(screen.getByRole("heading", { level: 4, name: "Advisor" })).toBeTruthy();
    expect(screen.getByText("Pick food")).toBeTruthy();
  });

  test("click_WhenBackAndActionsGiven_CallsBack", () => {
    const onClick = vi.fn();
    renderWithProviders(
      <PageHeader title="Car" back={{ label: "Back", onClick }} actions={<button type="button">add</button>} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "add" })).toBeTruthy();
  });
});
