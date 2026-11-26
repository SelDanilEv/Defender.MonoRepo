import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import { Currency } from "src/models/shared/Currency";

import ReviewPositionsTable, {
  ReviewPositionsTableProps,
} from "./ReviewPositionsTable";
import { ReviewRow } from "./reviewRows";

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: false,
    t: (key: string) => key,
  }),
}));

const amountLabel = "budgetTracker:review_dialog_position_amount_label";
const previousColumn = "budgetTracker:reviews_dialog_previous_amount_column";
const nameColumn = "budgetTracker:positions_table_name_column";
const currencyColumn = "budgetTracker:positions_table_currency_column";
const tagsColumn = "budgetTracker:positions_table_tags_column";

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

const renderTable = (overrides: Partial<ReviewPositionsTableProps> = {}) => {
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
        <ReviewPositionsTable {...props} />
      </ThemeProvider>
    </Provider>,
  );
  return props;
};

const getRow = (name: string) =>
  screen.getByText(name, { exact: false }).closest("tr") as HTMLElement;

describe("ReviewPositionsTable", () => {
  it("renders fields in name, currency, amount, previous, tags order", () => {
    renderTable();

    expect(
      screen.getAllByRole("columnheader").map((header) => header.textContent),
    ).toEqual([nameColumn, currencyColumn, amountLabel, previousColumn, tagsColumn]);

    const cells = within(getRow("Food (3)")).getAllByRole("cell");
    expect(cells[0].textContent).toBe("Food (3)");
    expect(cells[1].textContent).toBe("USD");
    expect(
      (within(cells[2]).getByLabelText(amountLabel) as HTMLInputElement).value,
    ).toBe("12.5");
    expect(cells[3].textContent).toBe("10");
    expect(cells[4].textContent).toBe("AlphaUSDzeta");
  });

  it("renders previous amount from lookup", () => {
    renderTable();

    const cells = within(getRow("Food (3)")).getAllByRole("cell");
    expect(cells[3].textContent).toBe("10");
  });

  it("renders empty previous cell when no previous amount exists", () => {
    renderTable();

    const cells = within(getRow("Rent (1)")).getAllByRole("cell");
    expect(cells[3].textContent).toBe("");
  });

  it("renders previous column header", () => {
    renderTable();

    expect(screen.getByText(previousColumn)).not.toBeNull();
  });

  it("uses a bounded fixed table with compact normal mode columns", () => {
    renderTable();

    const table = screen.getByRole("table");
    const container = table.parentElement as HTMLElement;

    expect(getComputedStyle(container).maxWidth).toBe("1200px");
    expect(getComputedStyle(table).tableLayout).toBe("fixed");
    expect(
      Array.from(table.querySelectorAll("col")).map((column) =>
        (column as HTMLElement).style.width,
      ),
    ).toEqual(["28%", "9%", "17%", "17%", "29%"]);
  });

  it("reserves useful name, tag and action widths in advanced mode", () => {
    renderTable({ isAdvancedMode: true });

    const table = screen.getByRole("table");
    expect(
      Array.from(table.querySelectorAll("col")).map((column) =>
        (column as HTMLElement).style.width,
      ),
    ).toEqual(["24%", "9%", "16%", "15%", "28%", "8%"]);
  });

  it("fits the advanced delete target inside its action column", () => {
    renderTable({ isAdvancedMode: true });

    const deleteButton = screen.getAllByRole("button", { name: "X" })[0];
    const actionCell = deleteButton.closest("td") as HTMLElement;
    const cellStyle = getComputedStyle(actionCell);
    const buttonStyle = getComputedStyle(deleteButton);

    expect(cellStyle.paddingLeft).toBe("0px");
    expect(cellStyle.paddingRight).toBe("0px");
    expect(buttonStyle.minWidth).toBe("40px");
    expect(buttonStyle.minHeight).toBe("48px");
    expect(buttonStyle.width).toBe("100%");
  });

  it("calls onAmountEnter with row id when Enter pressed in amount field", () => {
    const props = renderTable();

    const amountInput = within(getRow("Rent (1)")).getByLabelText(amountLabel);
    fireEvent.keyDown(amountInput, { key: "Enter" });

    expect(props.onAmountEnter).toHaveBeenCalledWith("row-b");
  });

  it("calls onRowChange with minor units when amount is typed", () => {
    const props = renderTable();

    const amountInput = within(getRow("Rent (1)")).getByLabelText(amountLabel);
    fireEvent.change(amountInput, { target: { value: "7.5" } });

    expect(props.onRowChange).toHaveBeenCalledWith("row-b", "amount", "750");
  });

  it("hides delete column when advanced mode is off", () => {
    renderTable();

    expect(screen.queryByRole("button", { name: "X" })).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(5);
  });

  it("calls onDeleteRequest once on a single delete click", () => {
    const props = renderTable({ isAdvancedMode: true });

    fireEvent.click(screen.getAllByRole("button", { name: "X" })[1]);

    expect(props.onDeleteRequest).toHaveBeenCalledTimes(1);
    expect(props.onDeleteRequest).toHaveBeenCalledWith("row-b");
  });

  it("keeps priority text out of the editable name value", () => {
    renderTable({ isAdvancedMode: true });

    const nameInputs = screen.getAllByLabelText(
      "budgetTracker:positions_table_name_column",
    ) as HTMLInputElement[];
    expect(nameInputs.map((input) => input.value)).toEqual(["Food", "Rent"]);
  });

  it("calls registerAmountInput for each row", () => {
    const props = renderTable();

    const registeredRowIds = vi
      .mocked(props.registerAmountInput)
      .mock.calls.filter(([, element]) => element !== null)
      .map(([rowId]) => rowId);
    expect(registeredRowIds).toEqual(expect.arrayContaining(["row-a", "row-b"]));
  });

  it("shows no matches message for empty rows", () => {
    renderTable({ rows: [] });

    expect(
      screen.getByText("budgetTracker:reviews_dialog_no_matches"),
    ).not.toBeNull();
  });

  it("labels the delete column header and advanced tag inputs for assistive tech", () => {
    renderTable({ isAdvancedMode: true });

    expect(
      screen.getByRole("columnheader", {
        name: "budgetTracker:reviews_dialog_delete_column",
      }),
    ).not.toBeNull();
    expect(
      screen.getAllByLabelText("budgetTracker:positions_dialog_tags_label"),
    ).toHaveLength(2);
  });

  it("leaves vertical scrolling to the dialog content", () => {
    renderTable();

    const container = screen.getByRole("table").parentElement as HTMLElement;
    expect(getComputedStyle(container).maxHeight).toBe("none");
    expect(getComputedStyle(container).overflow).toBe("visible");
    expect(
      getComputedStyle(screen.getAllByRole("columnheader")[0]).position,
    ).toBe("sticky");
  });
});
