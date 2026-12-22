import type { ComponentType } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

import Role from "src/consts/Role";
import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import WalletAccountsInfo from "./index";

vi.mock("src/appUtils", () => ({
  default: () => ({ isMobile: false, t: (key: string) => key }),
}));

vi.mock("src/components/Dialog", () => ({
  default: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));

vi.mock("./StartRechargeDialogBody", () => ({
  default: ({ request }: { request: { walletNumber: number; currency: string } }) => (
    <p>{`recharge ${request.walletNumber} ${request.currency}`}</p>
  ),
}));

const walletInfo = {
  walletNumber: 42,
  currencyAccounts: [
    { currency: "USD", balance: 1250 },
    { currency: "EUR", balance: 300 },
  ],
};

const AdminWallet = WalletAccountsInfo as unknown as ComponentType<{ walletInfo: typeof walletInfo }>;

const renderWallet = (role: string) => {
  const store = configureStore({
    reducer: {
      loading: () => ({ loading: false }),
      session: () => ({ user: { roles: [role] } }),
    },
  });

  return render(
    <Provider store={store}>
      <ThemeProvider theme={NebulaFighterTheme}>
        <AdminWallet walletInfo={walletInfo} />
      </ThemeProvider>
    </Provider>,
  );
};

describe("Admin WalletAccountsInfo", () => {
  test("render_WhenWalletHasAccounts_ShowsCurrencyAndBalance", () => {
    renderWallet(Role.Admin);

    expect(screen.getByText(/banking_page__wallet_title 42/)).toBeTruthy();
    expect(screen.getByText("USD")).toBeTruthy();
    expect(screen.getByText("12.5$")).toBeTruthy();
    expect(screen.getByText("3€")).toBeTruthy();
  });

  test("render_WhenNotSuperAdmin_HidesRecharge", () => {
    renderWallet(Role.Admin);

    expect(screen.queryAllByTestId("AddIcon")).toHaveLength(0);
  });

  test("recharge_WhenSuperAdminPicksAccount_OpensDialogForThatCurrency", () => {
    renderWallet(Role.SuperAdmin);
    const buttons = screen.getAllByTestId("AddIcon");

    fireEvent.click(buttons[1].closest("button") as HTMLElement);

    expect(buttons).toHaveLength(2);
    expect(screen.getByText("recharge 42 EUR")).toBeTruthy();
  });
});
