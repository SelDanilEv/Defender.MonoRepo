import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import ConfirmDialog from "./index";

const loadingReducer = (state = { loading: false }, _action: unknown) => state;

const renderDialog = (overrides: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) => {
  const props = {
    open: true,
    title: "Delete position",
    message: "This cannot be undone",
    confirmLabel: "Delete",
    cancelLabel: "Cancel",
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  const store = configureStore({ reducer: { loading: loadingReducer } });
  render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <ConfirmDialog {...props} />
      </ThemeProvider>
    </Provider>,
  );
  return props;
};

describe("ConfirmDialog", () => {
  it("renders title and message when open", () => {
    renderDialog();

    expect(screen.queryByText("Delete position")).not.toBeNull();
    expect(screen.queryByText("This cannot be undone")).not.toBeNull();
  });

  it("renders nothing when closed", () => {
    renderDialog({ open: false });

    expect(screen.queryByText("Delete position")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("calls onConfirm once on confirm click", () => {
    const props = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("calls onCancel once on cancel click", () => {
    const props = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
});
