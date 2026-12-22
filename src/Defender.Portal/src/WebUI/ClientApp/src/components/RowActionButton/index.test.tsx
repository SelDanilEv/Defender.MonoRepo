import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import RowActionButton from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

describe("RowActionButton", () => {
  test("click_WhenInsideClickableRow_DoesNotPropagate", () => {
    const onClick = vi.fn();
    const onRowClick = vi.fn();
    renderWithProviders(
      <div onClick={onRowClick}>
        <RowActionButton tone="warning" aria-label="Edit" icon={<span />} onClick={onClick} />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  test("hover_WhenDisabledWithTooltip_ShowsTooltipAndKeepsButtonName", async () => {
    renderWithProviders(
      <RowActionButton tone="error" aria-label="Delete" tooltip="In use" disabled icon={<span />} onClick={vi.fn()} />,
    );

    const button = screen.getByRole("button", { name: "Delete" });
    fireEvent.mouseOver(button.parentElement as HTMLElement);

    expect((await screen.findByRole("tooltip")).textContent).toContain("In use");
    expect(button).toHaveProperty("disabled", true);
  });
});
