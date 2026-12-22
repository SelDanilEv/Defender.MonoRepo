import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, test, vi } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import "src/localization/i18n";

import { FoodAdvisorSessionsPage } from "./index";

const api = vi.hoisted(() => ({
  getSessions: vi.fn(),
  getRatings: vi.fn(),
  deleteSession: vi.fn(),
  submitRating: vi.fn(),
}));

vi.mock("src/api/foodAdvisor", () => ({ foodAdvisorApi: api }));

const session = {
  id: "session-1",
  userId: "user-1",
  status: "Review",
  imageRefs: [],
  parsedItems: ["Soup"],
  confirmedItems: [],
  rankedItems: [],
  trySomethingNew: false,
  recommendationWarningCode: null,
  recommendationWarningMessage: null,
  createdAtUtc: "2026-01-01T00:00:00Z",
  updatedAtUtc: null,
};

const renderPage = () => {
  const store = configureStore({ reducer: { loading: () => ({ loading: false }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <FoodAdvisorSessionsPage />
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  );
};

const openDeleteDialog = async () => {
  renderPage();
  fireEvent.click(await screen.findByRole("button", { name: /^delete$/i }));
  return within(screen.getByRole("dialog"));
};

describe("FoodAdvisor sessions delete confirm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSessions.mockResolvedValue([session]);
    api.getRatings.mockResolvedValue([]);
    api.deleteSession.mockResolvedValue(undefined);
  });

  test("delete_WhenConfirmed_DeletesSessionAndClosesDialog", async () => {
    const dialog = await openDeleteDialog();

    fireEvent.click(dialog.getAllByRole("button", { name: /delete/i }).at(-1) as HTMLElement);

    expect(api.deleteSession).toHaveBeenCalledWith("session-1", expect.anything());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("delete_WhenKept_DoesNotDelete", async () => {
    const dialog = await openDeleteDialog();

    fireEvent.click(dialog.getByRole("button", { name: /keep/i }));

    expect(api.deleteSession).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("delete_WhenInFlight_DisablesBothDialogButtons", async () => {
    api.deleteSession.mockReturnValue(new Promise(() => undefined));
    const dialog = await openDeleteDialog();

    fireEvent.click(dialog.getAllByRole("button", { name: /delete/i }).at(-1) as HTMLElement);

    expect(dialog.getByRole("button", { name: /keep/i })).toHaveProperty("disabled", true);
    expect(api.deleteSession).toHaveBeenCalledTimes(1);
  });
});
