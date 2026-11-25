import { BudgetReview, BudgetReviewedPosition } from "src/models/budgetTracker/BudgetReview";
import { Currency } from "src/models/shared/Currency";

import {
  ReviewRow,
  buildPreviousAmounts,
  createEmptyRow,
  filterRows,
  findPreviousPositions,
  getNextRowId,
  getPreviousAmount,
  stripRowIds,
  selectNewReviewPreviousPositions,
  totalsByCurrency,
  withRowIds,
} from "./reviewRows";

const position = (
  overrides: Partial<BudgetReviewedPosition> = {},
): BudgetReviewedPosition => ({
  name: "Food",
  tags: ["daily"],
  amount: 1000,
  currency: Currency.USD,
  orderPriority: 1,
  ...overrides,
});

const row = (overrides: Partial<ReviewRow> = {}): ReviewRow => ({
  ...position(),
  rowId: "row-x",
  ...overrides,
});

describe("withRowIds", () => {
  it("withRowIds assigns unique ids", () => {
    const rows = withRowIds([position(), position(), position()]);

    expect(new Set(rows.map((r) => r.rowId)).size).toBe(3);
    expect(rows.every((r) => r.rowId.startsWith("row-"))).toBe(true);
  });
});

describe("createEmptyRow", () => {
  it("createEmptyRow uses given currency and blank name", () => {
    const created = createEmptyRow(Currency.PLN);

    expect(created.name).toBe("");
    expect(created.currency).toBe(Currency.PLN);
    expect(created.tags).toEqual([]);
    expect(created.rowId).toMatch(/^row-/);
  });
});

describe("stripRowIds", () => {
  it("stripRowIds removes row ids only", () => {
    const original = position({ name: "Rent" });

    expect(stripRowIds(withRowIds([original]))).toEqual([original]);
  });
});

describe("filterRows", () => {
  const rows = [
    row({ rowId: "a", name: "Groceries", tags: ["daily"] }),
    row({ rowId: "b", name: "Rent", tags: ["Home"] }),
  ];

  it("filterRows matches name ignoring case", () => {
    expect(filterRows(rows, "groc").map((r) => r.rowId)).toEqual(["a"]);
  });

  it("filterRows matches any tag", () => {
    expect(filterRows(rows, "home").map((r) => r.rowId)).toEqual(["b"]);
  });

  it("filterRows returns all rows for blank query", () => {
    expect(filterRows(rows, "  ")).toEqual(rows);
  });
});

describe("getNextRowId", () => {
  it("getNextRowId returns following id", () => {
    expect(getNextRowId(["a", "b", "c"], "a")).toBe("b");
  });

  it("getNextRowId returns undefined for last id", () => {
    expect(getNextRowId(["a", "b"], "b")).toBeUndefined();
  });

  it("getNextRowId returns undefined for unknown id", () => {
    expect(getNextRowId(["a", "b"], "z")).toBeUndefined();
  });
});

describe("totalsByCurrency", () => {
  it("totalsByCurrency sums per currency sorted by code", () => {
    const totals = totalsByCurrency([
      row({ currency: Currency.USD, amount: 100 }),
      row({ currency: Currency.EUR, amount: 50 }),
      row({ currency: Currency.USD, amount: 25 }),
    ]);

    expect(totals).toEqual([
      { currency: Currency.EUR, total: 50 },
      { currency: Currency.USD, total: 125 },
    ]);
  });

  it("totalsByCurrency sorts currency codes by ordinal comparison", () => {
    const totals = totalsByCurrency([
      row({ currency: "pln" as Currency, amount: 1 }),
      row({ currency: Currency.USD, amount: 1 }),
    ]);

    expect(totals.map((t) => t.currency)).toEqual(["USD", "pln"]);
  });

  it("totalsByCurrency treats empty and dash amounts as zero", () => {
    const totals = totalsByCurrency([
      row({ amount: "" as unknown as number }),
      row({ amount: "-" as unknown as number }),
      row({ amount: "12." as unknown as number }),
    ]);

    expect(totals).toEqual([{ currency: Currency.USD, total: 12 }]);
    expect(totals.every((t) => Number.isFinite(t.total))).toBe(true);
  });
});

describe("previous amounts", () => {
  it("buildPreviousAmounts keys by name and currency", () => {
    const previous = buildPreviousAmounts([
      position({ name: "Food", currency: Currency.USD, amount: 700 }),
    ]);

    expect(previous["Food|USD"]).toBe(700);
  });

  it("getPreviousAmount returns undefined when missing", () => {
    const previous = buildPreviousAmounts([position()]);

    expect(
      getPreviousAmount(previous, { name: "Other", currency: Currency.USD }),
    ).toBeUndefined();
  });

  it("getPreviousAmount returns stored amount", () => {
    const previous = buildPreviousAmounts([position({ amount: 0 })]);

    expect(
      getPreviousAmount(previous, { name: "Food", currency: Currency.USD }),
    ).toBe(0);
  });
});

describe("findPreviousPositions", () => {
  const review = (id: string, name: string): BudgetReview =>
    ({ id, positions: [position({ name })] }) as BudgetReview;
  const reviews = [review("new", "N"), review("mid", "M"), review("old", "O")];

  it("findPreviousPositions returns next older review positions", () => {
    expect(findPreviousPositions(reviews, "new")[0].name).toBe("M");
  });

  it("findPreviousPositions returns empty array for last review", () => {
    expect(findPreviousPositions(reviews, "old")).toEqual([]);
  });

  it("findPreviousPositions returns empty array for unknown id", () => {
    expect(findPreviousPositions(reviews, "zzz")).toEqual([]);
  });
});

describe("selectNewReviewPreviousPositions", () => {
  const latest = { id: "latest", positions: [position({ name: "Latest" })] };
  const template = [position({ name: "Template" })];

  it("uses the first review positions on the first page", () => {
    expect(
      selectNewReviewPreviousPositions(0, [latest as never], template),
    ).toEqual(latest.positions);
  });

  it("is empty on the first page when there are no reviews", () => {
    expect(selectNewReviewPreviousPositions(0, [], template)).toEqual([]);
  });

  it("falls back to template positions on later pages", () => {
    expect(
      selectNewReviewPreviousPositions(2, [latest as never], template),
    ).toBe(template);
  });
});
