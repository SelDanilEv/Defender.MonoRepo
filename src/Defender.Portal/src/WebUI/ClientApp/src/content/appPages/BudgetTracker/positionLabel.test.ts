import { formatPositionLabel } from "./positionLabel";

describe("formatPositionLabel", () => {
  it("formatPositionLabel appends priority in parentheses", () => {
    expect(formatPositionLabel("Rent", 7)).toBe("Rent (7)");
  });

  it("formatPositionLabel keeps priority 0", () => {
    expect(formatPositionLabel("Rent", 0)).toBe("Rent (0)");
  });
});
