import {
  BudgetReview,
  BudgetReviewedPosition,
} from "src/models/budgetTracker/BudgetReview";
import { Currency } from "src/models/shared/Currency";

export type ReviewRow = BudgetReviewedPosition & { rowId: string };

export interface CurrencyTotal {
  currency: Currency;
  total: number;
}

export type PreviousAmounts = Record<string, number>;

let rowCounter = 0;

const nextRowId = (): string => `row-${++rowCounter}`;

export const withRowIds = (positions: BudgetReviewedPosition[]): ReviewRow[] =>
  positions.map((position) => ({ ...position, rowId: nextRowId() }));

export const createEmptyRow = (currency: Currency): ReviewRow => ({
  rowId: nextRowId(),
  name: "",
  amount: 0,
  currency,
  tags: [],
  orderPriority: 0,
});

export const stripRowIds = (rows: ReviewRow[]): BudgetReviewedPosition[] =>
  rows.map(({ rowId: _rowId, ...position }) => position);

export const filterRows = (rows: ReviewRow[], query: string): ReviewRow[] => {
  const needle = query.trim().toLowerCase();
  if (!needle) return rows;

  return rows.filter(
    (row) =>
      row.name.toLowerCase().includes(needle) ||
      row.tags.some((tag) => tag.toLowerCase().includes(needle)),
  );
};

export const getNextRowId = (
  visibleRowIds: string[],
  currentRowId: string,
): string | undefined => {
  const index = visibleRowIds.indexOf(currentRowId);
  return index === -1 ? undefined : visibleRowIds[index + 1];
};

const toFiniteAmount = (amount: number | string): number => {
  const value = Number(amount);
  return Number.isFinite(value) ? value : 0;
};

export const totalsByCurrency = (
  rows: Pick<BudgetReviewedPosition, "currency" | "amount">[],
): CurrencyTotal[] => {
  const sums = new Map<Currency, number>();
  rows.forEach(({ currency, amount }) => {
    sums.set(currency, (sums.get(currency) ?? 0) + toFiniteAmount(amount));
  });

  return [...sums.entries()]
    .map(([currency, total]) => ({ currency, total }))
    .sort((left, right) =>
      left.currency < right.currency ? -1 : left.currency > right.currency ? 1 : 0,
    );
};

const previousAmountKey = (name: string, currency: Currency): string =>
  `${name}|${currency}`;

export const buildPreviousAmounts = (
  positions: BudgetReviewedPosition[],
): PreviousAmounts =>
  Object.fromEntries(
    positions.map((position) => [
      previousAmountKey(position.name, position.currency),
      position.amount,
    ]),
  );

export const getPreviousAmount = (
  previous: PreviousAmounts,
  row: { name: string; currency: Currency },
): number | undefined => previous[previousAmountKey(row.name, row.currency)];

export const findPreviousPositions = (
  reviews: BudgetReview[],
  reviewId: string,
): BudgetReviewedPosition[] => {
  const index = reviews.findIndex((review) => review.id === reviewId);
  if (index === -1) return [];
  return reviews[index + 1]?.positions ?? [];
};

export const selectNewReviewPreviousPositions = (
  page: number,
  reviews: BudgetReview[],
  templatePositions: BudgetReviewedPosition[],
): BudgetReviewedPosition[] =>
  page === 0 ? (reviews[0]?.positions ?? []) : templatePositions;
