import { render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";

import { Currency } from "src/models/shared/Currency";

import ReviewTotalsFooter from "./ReviewTotalsFooter";

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: false,
    t: (key: string) => key,
  }),
}));

const renderFooter = () =>
  render(
    <ThemeProvider theme={createTheme()}>
      <ReviewTotalsFooter
        totals={[
          { currency: Currency.EUR, total: 5000 },
          { currency: Currency.USD, total: 1250 },
        ]}
      >
        <button>Publish</button>
      </ReviewTotalsFooter>
    </ThemeProvider>,
  );

describe("ReviewTotalsFooter", () => {
  it("footer renders one total per currency", () => {
    renderFooter();

    expect(screen.getByText("50 €")).not.toBeNull();
    expect(screen.getByText("12.5 $")).not.toBeNull();
    expect(screen.getByText("budgetTracker:reviews_dialog_totals_label")).not.toBeNull();
  });

  it("footer renders children", () => {
    renderFooter();

    expect(screen.getByRole("button", { name: "Publish" })).not.toBeNull();
  });

  it("footer is sticky at the bottom", () => {
    const { container } = renderFooter();

    const style = getComputedStyle(container.firstElementChild as Element);
    expect(style.position).toBe("sticky");
    expect(style.bottom).toBe("0px");
  });
});
