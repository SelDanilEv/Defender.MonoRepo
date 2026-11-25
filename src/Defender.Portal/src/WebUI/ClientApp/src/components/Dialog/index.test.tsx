import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import CustomDialog from "./index";

const loadingReducer = (state = { loading: false }, _action: unknown) => state;

const renderDialog = (
  overrides: Partial<React.ComponentProps<typeof CustomDialog>> = {},
) => {
  const onClose = vi.fn();
  const store = configureStore({ reducer: { loading: loadingReducer } });
  render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <CustomDialog title="Title" open onClose={onClose} {...overrides}>
          <span>content</span>
        </CustomDialog>
      </ThemeProvider>
    </Provider>,
  );
  return { onClose };
};

describe("CustomDialog", () => {
  it("applies full screen paper class when fullScreen is true", () => {
    renderDialog({ fullScreen: true });

    expect(document.querySelector(".MuiDialog-paperFullScreen")).not.toBeNull();
  });

  it("does not apply full screen paper class by default", () => {
    renderDialog();

    expect(document.querySelector(".MuiDialog-paperFullScreen")).toBeNull();
  });

  it("calls onClose when close button clicked", () => {
    const { onClose } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
