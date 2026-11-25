import { amountToShow, parseAmountInput } from "./reviewAmount";

describe("amountToShow", () => {
  it("amountToShow divides minor units by 100", () => {
    expect(amountToShow(1250)).toBe("12.5");
  });

  it("amountToShow keeps trailing dot", () => {
    expect(amountToShow("1200.")).toBe("12.");
  });

  it("amountToShow passes empty and dash through", () => {
    expect(amountToShow("")).toBe("");
    expect(amountToShow("-")).toBe("-");
  });
});

describe("parseAmountInput", () => {
  it("parseAmountInput converts 12.5 to 1250", () => {
    expect(parseAmountInput("12.5")).toBe("1250");
  });

  it("parseAmountInput maps dot to 0.", () => {
    expect(parseAmountInput(".")).toBe("0.");
  });

  it("parseAmountInput keeps trailing dot", () => {
    expect(parseAmountInput("12.")).toBe("1200.");
  });

  it("parseAmountInput passes empty and dash through", () => {
    expect(parseAmountInput("")).toBe("");
    expect(parseAmountInput("-")).toBe("-");
  });

  it("parseAmountInput rejects letters", () => {
    expect(parseAmountInput("abc")).toBeUndefined();
  });
});
