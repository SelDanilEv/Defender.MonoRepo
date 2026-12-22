import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import { BankingSupportedCurrencies } from "src/consts/SupportedCurrencies";
import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import WalletAccountsInfo from "./index";

const navigate = vi.fn();

vi.mock("src/appUtils", () => ({
  default: () => ({ isMobile: false, t: (key: string) => key, react: { navigate } }),
}));

vi.mock("src/api/APIWrapper/APICallWrapper", () => ({ default: vi.fn() }));

vi.mock("src/components/Dialog", () => ({
  default: ({ open, title }: { open: boolean; title: string }) => (open ? <div role="dialog">{title}</div> : null),
}));

const renderWallet = (currencies: string[] = ["USD"]) => {
  const wallet = {
    walletNumber: 42,
    currencyAccounts: currencies.map((currency) => ({ currency, balance: 1250 })),
  };
  const store = configureStore({
    reducer: {
      loading: () => ({ loading: false }),
      wallet: () => wallet,
    },
  });

  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <WalletAccountsInfo />
      </ThemeProvider>
    </Provider>,
  );
};

describe("Shared WalletAccountsInfo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, "", "/banking");
  });

  test("render_WhenWalletHasAccounts_ShowsCurrencyAndBalance", () => {
    renderWallet();

    expect(screen.getByText(/banking_page__wallet_title 42/)).toBeTruthy();
    expect(screen.getByText("USD")).toBeTruthy();
    expect(screen.getByText("12.5$")).toBeTruthy();
  });

  test("create_WhenCurrencyIsMissing_OpensCreateDialog", () => {
    renderWallet();

    fireEvent.click(screen.getByText("banking_page__wallet_button_create_account"));

    expect(screen.getByRole("dialog").textContent).toBe("banking_page__wallet_dialog_title_create_account");
  });

  test("create_WhenAllCurrenciesExist_HidesCreateCard", () => {
    renderWallet([...BankingSupportedCurrencies]);

    expect(screen.queryByText("banking_page__wallet_button_create_account")).toBeNull();
  });

  test("recharge_WhenClicked_OpensRechargeDialog", () => {
    renderWallet();

    fireEvent.click(screen.getByRole("button", { name: "banking_page__wallet_button_recharge_or_refund" }));

    expect(screen.getByRole("dialog").textContent).toBe("banking_page__wallet_dialog_title_recharge_or_refund");
  });

  test.each([
    ["/banking", "banking_page__wallet_button_home", "/home"],
    ["/home", "banking_page__wallet_button_open_banking", "/banking"],
  ])("navigation_WhenOnPath_GoesToTheOtherPage", (path, label, target) => {
    window.history.pushState({}, "", path);
    renderWallet();

    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(navigate).toHaveBeenCalledWith(target);
  });

  test("refresh_WhenClicked_ReloadsWallet", () => {
    renderWallet();
    vi.mocked(APICallWrapper).mockClear();

    fireEvent.click(screen.getByRole("button", { name: "banking_page__wallet_button_refresh" }));

    expect(APICallWrapper).toHaveBeenCalledTimes(1);
  });
});
