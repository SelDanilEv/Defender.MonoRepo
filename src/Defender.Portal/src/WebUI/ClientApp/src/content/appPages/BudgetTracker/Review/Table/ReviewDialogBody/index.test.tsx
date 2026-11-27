import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { BudgetReview } from "src/models/budgetTracker/BudgetReview";
import { Currency } from "src/models/shared/Currency";
import { DialogMode } from "src/models/shared/DialogMode";

import { PublishReview } from "./actions";
import ReviewDialogBody from "./index";

const appUtilsState = vi.hoisted(() => ({ isMobile: false }));

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: appUtilsState.isMobile,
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
const searchLabel = "budgetTracker:reviews_dialog_search_label";
const advancedLabel = "budgetTracker:reviews_dialog_advanced_mode_label";

const createReview = (id = "review-1"): BudgetReview =>
  ({
    id,
    date: "2026-11-01",
    baseCurrency: Currency.USD,
    rates: { USD: 1 },
    positions: [
      {
        name: "Food",
        tags: ["daily", "shared", "USD"],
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
      {
        name: "Gym",
        tags: ["fit", "shared", "USD"],
        amount: 200,
        currency: Currency.USD,
        orderPriority: 3,
      },
    ],
  }) as unknown as BudgetReview;

const buildUi = (
  inputModel: BudgetReview,
  closeDialog: () => void,
  previousPositions?: BudgetReview["positions"],
) => {
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
      session: (state = { language: "en" }, _action: unknown) => state,
    },
  });
  return (
    <Provider store={store}>
      <ThemeProvider theme={createTheme()}>
        <ReviewDialogBody
          dialogMode={DialogMode.Update}
          inputModel={inputModel}
          closeDialog={closeDialog}
          previousPositions={previousPositions}
        />
      </ThemeProvider>
    </Provider>
  );
};

const enableAdvancedMode = () =>
  fireEvent.click(
    screen.getByLabelText("budgetTracker:reviews_dialog_advanced_mode_label"),
  );

const renderBody = ({ advanced = true } = {}) => {
  const closeDialog = vi.fn();
  const view = render(buildUi(createReview(), closeDialog));
  if (advanced) enableAdvancedMode();
  return {
    closeDialog,
    rerenderWith: (next: BudgetReview) =>
      view.rerender(buildUi(next, closeDialog)),
  };
};

const nameValues = () =>
  screen
    .getAllByLabelText(nameLabel)
    .map((input) => (input as HTMLInputElement).value);

const visibleRowNames = () =>
  Array.from(screen.getByRole("table").querySelectorAll("tbody tr")).map((row) => {
    const nameInput = row.querySelector(`input[aria-label="${nameLabel}"]`);
    const name = nameInput
      ? (nameInput as HTMLInputElement).value
      : row.querySelector("td")?.textContent?.replace(/\s+\(\d+\)$/, "");
    return name;
  });

const amountInputs = () =>
  screen.getAllByLabelText(amountLabel) as HTMLInputElement[];

const search = (value: string) =>
  fireEvent.change(screen.getByLabelText(searchLabel), { target: { value } });

describe("ReviewDialogBody", () => {
  beforeEach(() => {
    appUtilsState.isMobile = false;
    vi.mocked(PublishReview).mockClear();
  });

  it("delete button opens confirm dialog on single click", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);

    expect(
      screen.getByText("budgetTracker:reviews_dialog_delete_position_title"),
    ).not.toBeNull();
    expect(nameValues()).toEqual(["Food", "Rent", "Gym"]);
  });

  it("confirm removes only a non-first row and keeps the others", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[1]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    expect(nameValues()).toEqual(["Food", "Gym"]);
  });

  it("cancel keeps all rows", () => {
    renderBody();

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(nameValues()).toEqual(["Food", "Rent", "Gym"]);
  });

  it("changing the input model closes a pending delete confirmation", async () => {
    const { rerenderWith } = renderBody();
    fireEvent.click(screen.getAllByRole("button", { name: "X" })[0]);
    expect(screen.getByRole("dialog")).not.toBeNull();

    rerenderWith(createReview("review-2"));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(nameValues()).toEqual(["Food", "Rent", "Gym"]);
  });

  it("changing tags on one row does not revert amount typed in another row", () => {
    renderBody();

    fireEvent.change(amountInputs()[1], { target: { value: "75" } });
    const firstTagInput = screen.getAllByLabelText(tagsLabel)[0];
    fireEvent.change(firstTagInput, { target: { value: "extra" } });
    fireEvent.keyDown(firstTagInput, { key: "Enter" });

    expect(screen.getByText("extra")).not.toBeNull();
    expect(amountInputs()[1].value).toBe("75");
  });

  it("changing currency swaps currency tag", () => {
    renderBody();

    fireEvent.mouseDown(screen.getAllByRole("combobox")[0]);
    fireEvent.click(screen.getByRole("option", { name: "EUR" }));

    const firstRow = screen.getAllByRole("row")[1];
    const chipLabels = within(firstRow)
      .getAllByText(/^(EUR|USD|daily|shared)$/, { selector: ".MuiChip-label" })
      .map((chip) => chip.textContent);
    expect(chipLabels).toContain("EUR");
    expect(chipLabels).not.toContain("USD");
  });

  it("publish sends positions without row ids", () => {
    renderBody();

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    const publishedReview = vi.mocked(PublishReview).mock.calls[0][0];
    expect(publishedReview.positions).toHaveLength(3);
    publishedReview.positions.forEach((position) => {
      expect(position).not.toHaveProperty("rowId");
    });
  });

  it("centers the filter bar within the table max width", () => {
    renderBody();

    const filterBar = screen
      .getByLabelText("budgetTracker:reviews_dialog_search_label")
      .closest(".MuiGrid-container") as HTMLElement;
    const style = getComputedStyle(filterBar);
    expect(style.maxWidth).toBe("1200px");
    expect(style.marginLeft).toBe("auto");
    expect(style.marginRight).toBe("auto");
  });

  it("search filters visible rows by name", () => {
    renderBody();

    search("foo");

    expect(nameValues()).toEqual(["Food"]);
  });

  it("search filters visible rows by tag", () => {
    renderBody();

    search("home");

    expect(nameValues()).toEqual(["Rent"]);
  });

  it("advanced toggle preserves search results", () => {
    renderBody({ advanced: false });
    search("home");

    fireEvent.click(screen.getByLabelText(advancedLabel));

    expect(visibleRowNames()).toEqual(["Rent"]);
    expect(screen.getAllByLabelText(tagsLabel)).toHaveLength(1);

    fireEvent.click(screen.getByLabelText(advancedLabel));

    expect(visibleRowNames()).toEqual(["Rent"]);
    expect(screen.queryByLabelText(tagsLabel)).toBeNull();
  });

  it("publish sends all rows including hidden ones", () => {
    renderBody();
    search("home");

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    const publishedReview = vi.mocked(PublishReview).mock.calls[0][0];
    expect(publishedReview.positions.map((position) => position.name)).toEqual([
      "Food",
      "Rent",
      "Gym",
    ]);
  });

  it("Enter in an amount field focuses the next visible amount input", () => {
    renderBody();
    search("shared");
    expect(amountInputs()).toHaveLength(2);
    const [foodAmount, gymAmount] = amountInputs();

    foodAmount.focus();
    fireEvent.keyDown(foodAmount, { key: "Enter" });

    expect(document.activeElement).toBe(gymAmount);
  });

  it("Enter in the last visible amount does not move focus", () => {
    renderBody();
    search("shared");
    const gymAmount = amountInputs()[1];

    gymAmount.focus();
    fireEvent.keyDown(gymAmount, { key: "Enter" });

    expect(document.activeElement).toBe(gymAmount);
  });

  it("footer totals include rows hidden by search", () => {
    renderBody();

    search("home");

    expect(screen.getByText("62 $")).not.toBeNull();
  });

  it("keeps totals footer outside the row scroller", () => {
    renderBody();

    const rowScroller = document.querySelector(".MuiDialogContent-root");
    const footerTotals = screen.getByText(
      "budgetTracker:reviews_dialog_totals_label",
    );

    expect(rowScroller?.contains(footerTotals)).toBe(false);
    expect(rowScroller?.nextElementSibling?.contains(footerTotals)).toBe(true);
  });

  it("footer totals stay finite while an amount is mid-edit", () => {
    renderBody();

    fireEvent.change(amountInputs()[0], { target: { value: "-" } });

    expect(screen.getByText("52 $")).not.toBeNull();
    expect(document.body.textContent).not.toContain("NaN");
  });

  it("renders cards when isMobile is true", () => {
    appUtilsState.isMobile = true;
    const { container } = render(buildUi(createReview(), vi.fn()));

    expect(container.querySelectorAll(".MuiCard-root")).toHaveLength(3);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps publish accessible and full width on mobile", () => {
    appUtilsState.isMobile = true;
    render(buildUi(createReview(), vi.fn()));

    const publishButton = screen.getByRole("button", { name: "Publish" });
    expect(publishButton.classList.contains("MuiButton-fullWidth")).toBe(true);
    expect(getComputedStyle(publishButton).minHeight).toBe("48px");
  });

  it("renders a table when isMobile is false", () => {
    renderBody({ advanced: false });

    expect(screen.getByRole("table")).not.toBeNull();
  });

  it("shows previous amounts from previousPositions", () => {
    render(
      buildUi(createReview(), vi.fn(), [
        {
          name: "Food",
          tags: [],
          amount: 700,
          currency: Currency.USD,
          orderPriority: 1,
        },
      ]),
    );

    const foodRow = screen.getByText("Food (1)").closest("tr") as HTMLElement;
    expect(within(foodRow).getAllByRole("cell")[3].textContent).toBe("7");
  });
});
