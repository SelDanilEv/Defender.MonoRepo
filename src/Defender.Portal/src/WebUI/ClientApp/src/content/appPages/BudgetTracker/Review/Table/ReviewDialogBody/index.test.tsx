import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { BudgetReview } from "src/models/budgetTracker/BudgetReview";
import { Currency } from "src/models/shared/Currency";
import { DialogMode } from "src/models/shared/DialogMode";

import { PublishReview } from "./actions";
import ReviewDialogBody from "./index";

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: false,
    t: (key: string) => key,
  }),
}));

vi.mock("./actions", () => ({
  PublishReview: vi.fn(),
  DeleteReview: vi.fn(),
}));

vi.mock(
  "src/components/LockedComponents/LockedDatePicker/LockedDatePicker",
  () => ({
    default: () => <input aria-label="date-stub" />,
  }),
);

const amountLabel = "budgetTracker:review_dialog_position_amount_label";
const tagsLabel = "budgetTracker:positions_dialog_tags_label";
const nameLabel = "budgetTracker:positions_table_name_column";

const createReview = (): BudgetReview =>
  ({
    id: "review-1",
    date: "2026-11-01",
    baseCurrency: Currency.USD,
    rates: { USD: 1 },
    positions: [
      {
        name: "Food",
        tags: ["daily", "USD"],
        amount: 1000,
        currency: Currency.USD,
        orderPriority: 1,
      },
      {
        name: "Rent",
        tags: ["home", "USD"],
        amount: 5000,
        currency: Currency.USD,
        orderPriority: 2,
      },
    ],
  }) as unknown as BudgetReview;

const renderBody = (closeDialog = vi.fn()) => {
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
      session: (state = { language: "en" }, _action: unknown) => state,
    },
  });
  render(
    <Provider store={store}>
      <ThemeProvider theme={createTheme()}>
        <ReviewDialogBody
          dialogMode={DialogMode.Update}
          inputModel={createReview()}
          closeDialog={closeDialog}
        />
      </ThemeProvider>
    </Provider>,
  );
  fireEvent.click(
    screen.getByLabelText("budgetTracker:reviews_dialog_advanced_mode_label"),
  );
  return closeDialog;
};

const nameValues = () =>
  screen
    .getAllByLabelText(nameLabel)
    .map((input) => (input as HTMLInputElement).value);

const amountInputs = () =>
  screen.getAllByLabelText(amountLabel) as HTMLInputElement[];

describe("ReviewDialogBody", () => {
  beforeEach(() => {
    vi.mocked(PublishReview).mockClear();
  });

  it("delete button opens confirm dialog on single click", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);

    expect(
      screen.getByText("budgetTracker:reviews_dialog_delete_position_title"),
    ).not.toBeNull();
    expect(nameValues()).toEqual(["Food", "Rent"]);
  });

  it("confirm removes only that row", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(nameValues()).toEqual(["Rent"]);
  });

  it("cancel keeps all rows", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(nameValues()).toEqual(["Food", "Rent"]);
  });

  it("changing tags on one row does not revert amount typed in another row", () => {
    renderBody();

    fireEvent.change(amountInputs()[1], { target: { value: "75" } });
    const firstTagInput = screen
      .getAllByText(tagsLabel)[0]
      .parentElement!.querySelector("input")!;
    fireEvent.change(firstTagInput, { target: { value: "extra" } });
    fireEvent.keyDown(firstTagInput, { key: "Enter" });

    expect(screen.getByText("extra")).not.toBeNull();
    expect(amountInputs()[1].value).toBe("75");
  });

  it("changing currency swaps currency tag", () => {
    renderBody();

    fireEvent.mouseDown(screen.getAllByRole("combobox")[0]);
    fireEvent.click(screen.getByRole("option", { name: "EUR" }));

    const firstTagList = screen.getAllByText(tagsLabel)[0].parentElement!;
    expect(within(firstTagList).queryByText("EUR")).not.toBeNull();
    expect(within(firstTagList).queryByText("USD")).toBeNull();
  });

  it("publish sends positions without row ids", () => {
    renderBody();

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    const publishedReview = vi.mocked(PublishReview).mock.calls[0][0];
    expect(publishedReview.positions).toHaveLength(2);
    publishedReview.positions.forEach((position) => {
      expect(position).not.toHaveProperty("rowId");
    });
  });
});
