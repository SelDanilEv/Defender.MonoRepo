import { Currency } from "src/models/shared/Currency";
import { BudgetDiagramGroup } from "src/models/budgetTracker/BudgetDiagramGroups";
import { BudgetHistory } from "src/models/budgetTracker/BudgetHistory";

import { buildDatasetItemId } from "./convention";
import { mapToDataset } from "./dataset";

const group: BudgetDiagramGroup = {
  id: "group1",
  name: "Group1",
  isActive: true,
  tags: ["available"],
  mainColor: "#336699",
  showTrendLine: false,
  trendLineColor: "#996633",
};

const buildHistory = (amountsInCents: number[]): BudgetHistory =>
  ({
    allowedCurrencies: [Currency.USD],
    history: [
      {
        date: new Date("2026-01-01"),
        baseCurrency: Currency.USD,
        rates: {},
        positions: amountsInCents.map((amount, index) => ({
          name: `Position ${index}`,
          currency: Currency.USD,
          tags: ["available"],
          amount,
        })),
      },
    ],
  }) as unknown as BudgetHistory;

describe("mapToDataset", () => {
  test("mapToDataset_WhenSumHasCents_FloorsToWholeAmount", () => {
    const dataset = mapToDataset(buildHistory([12350, 49]), [group]);

    expect(dataset[0][buildDatasetItemId(Currency.USD, group.id)]).toBe(123);
  });

  test("mapToDataset_WhenSumIsFractionalCents_FloorsToWholeAmount", () => {
    const dataset = mapToDataset(buildHistory([19999.7]), [group]);

    expect(dataset[0][buildDatasetItemId(Currency.USD, group.id)]).toBe(199);
  });
});
