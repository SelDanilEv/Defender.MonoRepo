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

  it("keeps footer content inside 16px horizontal gutters", () => {
    const { container } = renderFooter();

    const style = getComputedStyle(container.firstElementChild as Element);
    expect(style.paddingLeft).toBe("16px");
    expect(style.paddingRight).toBe("16px");
  });

  it("centers footer content within the table max width", () => {
    renderFooter();

    const row = screen
      .getByText("budgetTracker:reviews_dialog_totals_label")
      .closest(".MuiGrid-container") as HTMLElement;
    const style = getComputedStyle(row);
    expect(style.maxWidth).toBe("1200px");
    expect(style.marginLeft).toBe("auto");
    expect(style.marginRight).toBe("auto");
  });

  it("lets totals chips wrap within the footer width", () => {
    renderFooter();

    const totals = screen.getByText("50 €").closest(".MuiGrid-root") as HTMLElement;
    const style = getComputedStyle(totals);
    expect(style.minWidth).toBe("0px");
    expect(style.maxWidth).toBe("100%");
  });

  it("footer does not require sticky positioning", () => {
    const { container } = renderFooter();

    const style = getComputedStyle(container.firstElementChild as Element);
    expect(style.position).toBe("static");
  });
});
