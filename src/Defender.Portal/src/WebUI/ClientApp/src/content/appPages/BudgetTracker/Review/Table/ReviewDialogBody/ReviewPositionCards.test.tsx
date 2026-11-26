import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { Currency } from "src/models/shared/Currency";

import ReviewPositionCards from "./ReviewPositionCards";
import { ReviewPositionsTableProps } from "./ReviewPositionsTable";
import { ReviewRow } from "./reviewRows";

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: true,
    t: (key: string) => key,
  }),
}));

const amountLabel = "budgetTracker:review_dialog_position_amount_label";

const rows: ReviewRow[] = [
  {
    rowId: "row-a",
    name: "Food",
    tags: ["zeta", "Alpha", "USD"],
    amount: 1250,
    currency: Currency.USD,
    orderPriority: 3,
  },
  {
    rowId: "row-b",
    name: "Rent",
    tags: ["home"],
    amount: 5000,
    currency: Currency.EUR,
    orderPriority: 1,
  },
];

const renderCards = (overrides: Partial<ReviewPositionsTableProps> = {}) => {
  const props: ReviewPositionsTableProps = {
    rows,
    previousAmounts: { "Food|USD": 1000 },
    isAdvancedMode: false,
    disabled: false,
    onRowChange: vi.fn(),
    onDeleteRequest: vi.fn(),
    registerAmountInput: vi.fn(),
    onAmountEnter: vi.fn(),
    ...overrides,
  };
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
    },
  });
  render(
    <Provider store={store}>
      <ThemeProvider theme={createTheme()}>
        <ReviewPositionCards {...props} />
      </ThemeProvider>
    </Provider>,
  );
  return props;
};

const getCard = (name: string) =>
  screen.getByText(name, { exact: false }).closest(".MuiCard-root") as HTMLElement;

describe("ReviewPositionCards", () => {
  it("keeps review fields in name, currency, amount, previous, tags order", () => {
    renderCards();

    const card = getCard("Food (3)");
    const cardGrid = card.querySelector(".MuiCardContent-root > .MuiGrid-root");
    const fieldOrder = Array.from(cardGrid?.children ?? [])
      .map((field) => {
        if (field.querySelector(`[aria-label="${amountLabel}"]`)) return "Amount";
        if (field.querySelector(".MuiChip-root")) return "Tags";

        const text = field.textContent?.trim();
        if (text === "Food (3)") return "Name";
        if (text === "USD") return "Currency";
        if (text === "10") return "Previous";
        return undefined;
      })
      .filter(Boolean);

    expect(fieldOrder).toEqual(["Name", "Currency", "Amount", "Previous", "Tags"]);
  });

  it("cards render the same fields as the table for each row", () => {
    renderCards();

    const foodCard = getCard("Food (3)");
    expect(within(foodCard).getByText("Food (3)")).not.toBeNull();
    const tagLabels = within(foodCard)
      .getAllByText(/^(Alpha|USD|zeta)$/, { selector: ".MuiChip-label" })
      .map((chip) => chip.textContent);
    expect(tagLabels).toEqual(["Alpha", "USD", "zeta"]);
    expect(
      (within(foodCard).getByLabelText(amountLabel) as HTMLInputElement).value,
    ).toBe("12.5");
    expect(within(foodCard).getByText("10")).not.toBeNull();
    expect(within(getCard("Rent (1)")).getByText("EUR")).not.toBeNull();
  });

  it("cards call onAmountEnter when Enter is pressed in an amount field", () => {
    const props = renderCards();

    fireEvent.keyDown(
      within(getCard("Rent (1)")).getByLabelText(amountLabel),
      { key: "Enter" },
    );

    expect(props.onAmountEnter).toHaveBeenCalledWith("row-b");
  });

  it("cards call onDeleteRequest on a single click", () => {
    const props = renderCards({ isAdvancedMode: true });

    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);

    expect(props.onDeleteRequest).toHaveBeenCalledTimes(1);
    expect(props.onDeleteRequest).toHaveBeenCalledWith("row-b");
  });

  it("cards hide delete buttons outside advanced mode", () => {
    renderCards();

    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });
});
