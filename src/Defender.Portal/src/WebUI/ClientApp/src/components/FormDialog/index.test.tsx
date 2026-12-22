import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import FormDialog from "./index";

const renderWithProviders = (node: React.ReactNode, loading = false) => {
  const store = configureStore({ reducer: { loading: () => ({ loading }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>{node}</ThemeProvider>
    </Provider>,
  );
};

const renderDialog = (overrides: Partial<React.ComponentProps<typeof FormDialog>> = {}) => {
  const props = {
    open: true,
    title: "Vehicle",
    submitLabel: "Save",
    cancelLabel: "Cancel",
    onSubmit: vi.fn(),
    onClose: vi.fn(),
    children: <input aria-label="name" />,
    ...overrides,
  };
  renderWithProviders(<FormDialog {...props} />);
  return props;
};

describe("FormDialog", () => {
  test("submit_WhenFormSubmitted_CallsOnSubmitAndPreventsReload", () => {
    const props = renderDialog();
    const form = screen.getByRole("textbox", { name: "name" }).closest("form") as HTMLFormElement;

    const notPrevented = fireEvent.submit(form);

    expect(notPrevented).toBe(false);
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("type", "submit");
  });

  test("close_WhenBusy_IsBlocked", () => {
    const props = renderDialog({ busy: true });

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(props.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true);
  });

  test("close_WhenIdle_CallsOnClose", () => {
    const props = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  test("actions_WhenActionSxGiven_AppliesItToBothButtons", () => {
    renderDialog({ actionSx: { minHeight: 44 } });

    for (const name of ["Cancel", "Save"]) {
      expect(getComputedStyle(screen.getByRole("button", { name })).minHeight).toBe("44px");
    }
  });

  test("submit_WhenSubmitDisabled_DoesNotCallOnSubmit", () => {
    const props = renderDialog({ submitDisabled: true });

    fireEvent.submit(screen.getByRole("textbox", { name: "name" }).closest("form") as HTMLFormElement);

    expect(props.onSubmit).not.toHaveBeenCalled();
  });
});
