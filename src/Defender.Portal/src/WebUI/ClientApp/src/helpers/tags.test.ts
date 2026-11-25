import { sortTags, swapCurrencyTag } from "./tags";

describe("tags", () => {
  it("sortTags orders _x, B, a as a, B, _x", () => {
    expect(sortTags(["_x", "B", "a"])).toEqual(["a", "B", "_x"]);
  });

  it("sortTags returns empty array for undefined", () => {
    expect(sortTags(undefined)).toEqual([]);
  });

  it("sortTags does not mutate input", () => {
    const input = ["b", "a"];
    sortTags(input);
    expect(input).toEqual(["b", "a"]);
  });

  it("swapCurrencyTag replaces PLN with USD and keeps others sorted", () => {
    expect(swapCurrencyTag(["PLN", "food", "Bills"], "PLN", "USD")).toEqual([
      "Bills",
      "food",
      "USD",
    ]);
  });

  it("swapCurrencyTag does not duplicate an existing target tag", () => {
    expect(swapCurrencyTag(["PLN", "usd"], "PLN", "USD")).toEqual(["usd"]);
  });

  it("swapCurrencyTag keeps tags when currencies are equal", () => {
    expect(swapCurrencyTag(["b", "PLN", "a"], "PLN", "PLN")).toEqual([
      "a",
      "b",
      "PLN",
    ]);
  });
});
