import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import GroupsTable from ".";

vi.mock("src/appUtils", () => ({
  default: () => ({ isMobile: false, t: (key: string) => key }),
}));

vi.mock("src/components/Dialog", () => ({
  default: ({ open, fullScreen }: { open: boolean; fullScreen?: boolean }) => (
    <div
      data-testid="dialog"
      data-open={String(open)}
      data-fullscreen={String(Boolean(fullScreen))}
    />
  ),
}));

vi.mock("./GroupDialogBody", () => ({ default: () => null }));

const renderTable = () => {
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
      session: (state = { language: "en" }, _action: unknown) => state,
      wallet: (state = { walletNumber: "" }, _action: unknown) => state,
    },
  });
  const theme = createTheme({
    colors: { warning: { lighter: "#fff3e0" }, error: { lighter: "#ffebee" } },
  } as never);

  return render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <GroupsTable
          groups={[]}
          applyPagination={vi.fn()}
          pagination={{ totalItemsCount: 0 } as never}
          refresh={vi.fn()}
        />
      </ThemeProvider>
    </Provider>,
  );
};

describe("GroupsTable dialog", () => {
  it("opens the group editor full screen", () => {
    renderTable();

    fireEvent.click(screen.getByTestId("AddIcon"));

    expect(screen.getByTestId("dialog").getAttribute("data-open")).toBe("true");
    expect(screen.getByTestId("dialog").getAttribute("data-fullscreen")).toBe("true");
  });
});
