import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import { BudgetReview } from "src/models/budgetTracker/BudgetReview";
import { Currency } from "src/models/shared/Currency";
import { DialogMode } from "src/models/shared/DialogMode";

import ReviewsTable from "./index";
import {
  buildPreviousAmounts,
  getPreviousAmount,
} from "./ReviewDialogBody/reviewRows";

const dialogBodyProps = vi.hoisted(() => ({
  latest: undefined as Record<string, any> | undefined,
}));

vi.mock("src/appUtils", () => ({
  default: () => ({
    isMobile: false,
    t: (key: string) => key,
  }),
}));

vi.mock("src/api/APIWrapper/APICallWrapper", () => ({
  default: vi.fn(),
}));

vi.mock("./ReviewDialogBody", () => ({
  default: (props: Record<string, any>) => {
    dialogBodyProps.latest = props;
    return <div data-testid="dialog-body" />;
  },
}));

vi.mock("src/components/Dialog", () => ({
  default: ({
    open,
    fullScreen,
    contentLayout,
    children,
  }: {
    open: boolean;
    fullScreen?: boolean;
    contentLayout?: string;
    children: React.ReactNode;
  }) => (
    <div
      data-testid="dialog"
      data-open={String(open)}
      data-fullscreen={String(Boolean(fullScreen))}
      data-content-layout={contentLayout}
    >
      {children}
    </div>
  ),
}));

const createPosition = (name: string, amount: number) => ({
  name,
  tags: [],
  amount,
  currency: Currency.USD,
  orderPriority: 1,
});

const createReview = (id: string, date: string, amount: number): BudgetReview =>
  ({
    id,
    date,
    baseCurrency: Currency.USD,
    rates: { USD: 1 },
    positions: [createPosition("Food", amount)],
  }) as unknown as BudgetReview;

const newerReview = createReview("review-new", "2026-11-02", 3000);
const olderReview = createReview("review-old", "2026-11-01", 2000);
const templateReview = {
  ...createReview("", "2026-11-03", 4000),
  positions: [createPosition("Food", 4000), createPosition("Rent", 9000)],
} as BudgetReview;

const renderTable = (reviews: BudgetReview[] = [newerReview, olderReview]) => {
  const store = configureStore({
    reducer: {
      loading: (state = { loading: false }, _action: unknown) => state,
      session: (state = { language: "en" }, _action: unknown) => state,
      wallet: (state = { walletNumber: "" }, _action: unknown) => state,
    },
  });
  const theme = createTheme({
    colors: {
      warning: { lighter: "#fff3e0" },
      error: { lighter: "#ffebee" },
    },
  } as never);
  render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <ReviewsTable
          reviews={reviews}
          applyPagination={vi.fn()}
          pagination={{ totalItemsCount: 100 } as never}
          refresh={vi.fn()}
        />
      </ThemeProvider>
    </Provider>,
  );
};

const dialogElement = () => screen.getByTestId("dialog");

describe("ReviewsTable review editor wiring", () => {
  beforeEach(() => {
    dialogBodyProps.latest = undefined;
    vi.mocked(APICallWrapper).mockReset();
    vi.mocked(APICallWrapper).mockImplementation((async ({ onSuccess }: any) => {
      await onSuccess({ json: async () => templateReview });
    }) as never);
  });

  const openTemplate = async () => {
    fireEvent.click(screen.getByTestId("AddIcon"));
    await waitFor(() =>
      expect(dialogBodyProps.latest?.dialogMode).toBe(DialogMode.Update),
    );
  };

  it("opens the review dialog in full screen for a new review", async () => {
    renderTable();

    await openTemplate();

    expect(dialogElement().dataset.fullscreen).toBe("true");
    expect(dialogElement().dataset.contentLayout).toBe("fullHeight");
  });

  it("opens the review dialog in full screen when editing", () => {
    renderTable();

    fireEvent.click(screen.getAllByTestId("EditNoteIcon")[0]);

    expect(dialogBodyProps.latest?.dialogMode).toBe(DialogMode.Update);
    expect(dialogElement().dataset.fullscreen).toBe("true");
  });

  it("opens the review dialog in full screen when deleting", () => {
    renderTable();

    fireEvent.click(screen.getAllByTestId("DeleteIcon")[0]);

    expect(dialogBodyProps.latest?.dialogMode).toBe(DialogMode.Delete);
    expect(dialogElement().dataset.fullscreen).toBe("true");
  });

  it("passes the latest review positions as previous positions for a new review", async () => {
    renderTable();

    await openTemplate();

    expect(dialogBodyProps.latest?.previousPositions).toEqual(
      newerReview.positions,
    );
  });

  it("new review previous amount matches by name and currency and is empty otherwise", async () => {
    renderTable([olderReview]);

    await openTemplate();

    const previous = buildPreviousAmounts(
      dialogBodyProps.latest?.previousPositions,
    );
    const [food, rent] = templateReview.positions;
    expect(getPreviousAmount(previous, food)).toBe(2000);
    expect(getPreviousAmount(previous, rent)).toBeUndefined();
  });

  it("new review has no previous amounts when there are no reviews", async () => {
    renderTable([]);

    await openTemplate();

    const previous = buildPreviousAmounts(
      dialogBodyProps.latest?.previousPositions,
    );
    expect(getPreviousAmount(previous, templateReview.positions[0])).toBeUndefined();
  });

  it("passes template positions as previous positions on a later page", async () => {
    renderTable();
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));

    await openTemplate();

    expect(dialogBodyProps.latest?.previousPositions).toEqual(
      templateReview.positions,
    );
  });

  it("passes empty previous positions for a new review when no reviews exist", async () => {
    renderTable([]);

    await openTemplate();

    expect(dialogBodyProps.latest?.previousPositions).toEqual([]);
  });

  it("passes next older review positions as previous positions when editing", () => {
    renderTable();

    fireEvent.click(screen.getAllByTestId("EditNoteIcon")[0]);

    expect(dialogBodyProps.latest?.previousPositions).toEqual(
      olderReview.positions,
    );
  });

  it("passes empty previous positions for the oldest review", () => {
    renderTable();

    fireEvent.click(screen.getAllByTestId("EditNoteIcon")[1]);

    expect(dialogBodyProps.latest?.previousPositions).toEqual([]);
  });

  it("passes empty previous positions in delete mode", () => {
    renderTable();

    fireEvent.click(screen.getAllByTestId("DeleteIcon")[0]);

    expect(dialogBodyProps.latest?.previousPositions).toEqual([]);
  });

  it("does not reuse template previous positions after opening an existing review", async () => {
    renderTable();
    await openTemplate();

    fireEvent.click(screen.getAllByTestId("EditNoteIcon")[1]);

    expect(dialogBodyProps.latest?.previousPositions).toEqual([]);
  });
});
