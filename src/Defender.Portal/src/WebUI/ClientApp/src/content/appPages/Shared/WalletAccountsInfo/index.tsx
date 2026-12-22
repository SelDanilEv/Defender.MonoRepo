import {
  Typography,
  Grid,
  Divider,
  Card,
  CardActionArea,
} from "@mui/material";
import { connect } from "react-redux";

import AddTwoToneIcon from "@mui/icons-material/AddTwoTone";

import useUtils from "src/appUtils";
import { useEffect, useRef, useState } from "react";
import { WalletInfo } from "src/models/banking/WalletInfo";
import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import apiUrls from "src/api/apiUrls";
import { AvatarAddWrapper, CardAddAction } from "./styledComponents";
import CurrencyAccountCard from "./CurrencyAccountCard";
import TableCardHeader from "src/components/TableCardHeader";
import RefreshButton from "src/components/Buttons/RefreshButton";
import CustomDialog from "src/components/Dialog";
import CreateAccountDialogBody from "./CreateAccountDialogBody";
import { BankingSupportedCurrencies } from "src/consts/SupportedCurrencies";
import RechargeOrRefundDialogBody from "./RechargeOrRefundDialogBody";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";

import HomeIcon from "@mui/icons-material/Home";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import { updateWalletInfo } from "src/actions/walletActions";

const WalletAccountsInfo = (props: any) => {
  const u = useUtils();
  const utilsRef = useRef(u);
  utilsRef.current = u;
  const updateUIWalletInfoRef = useRef<(walletInfo: WalletInfo) => void>(() => undefined);

  useEffect(() => {
    let isMounted = true;

    const updateWalletInfo = () => {
      APICallWrapper({
        url: `${apiUrls.banking.walletInfo}`,
        options: {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
          cache: "default",
        },
        utils: utilsRef.current,
        onSuccess: async (response) => {
          const walletInfo: WalletInfo = await response.json();
          if (isMounted) {
            // Check if the component is still mounted
            updateUIWalletInfoRef.current(walletInfo);
          }
        },
        showError: false,
      });
    };

    updateWalletInfo();

    return () => {
      isMounted = false; // Set isMounted to false when the component unmounts
    };
  }, []);

  const [wallet, setWallet] = useState<WalletInfo>(props.walletInfo);

  const [showCreateAccountDialog, setShowCreateAccountDialog] =
    useState<boolean>(false);
  const [
    showRechargeOrRefundAccountDialog,
    setShowRechargeOrRefundAccountDialog,
  ] = useState<boolean>(false);

  const updateWalletInfo = () => {
    APICallWrapper({
      url: `${apiUrls.banking.walletInfo}`,
      options: {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "default",
      },
      utils: u,
      onSuccess: async (response) => {
        const walletInfo: WalletInfo = await response.json();
        updateUIWalletInfo(walletInfo);
      },
      showError: false,
    });
  };

  const updateUIWalletInfo = (walletInfo: WalletInfo) => {
    props.updateWalletInfo(walletInfo);
    setWallet(walletInfo);
  };
  updateUIWalletInfoRef.current = updateUIWalletInfo;

  const displayAccounts = () => {
    let result = [];

    if (wallet.walletNumber) {
      for (const account of wallet.currencyAccounts) {
        result.push(
          <Grid
            key={account.currency}
            size={{
              xs: 12,
              sm: 6,
              md: 2
            }}>
            <CurrencyAccountCard currency={account.currency} balance={account.balance} />
          </Grid>
        );
      }

      if (result.length < BankingSupportedCurrencies.length)
        result.push(
          <Grid
            key={-1}
            size={{
              xs: 12,
              sm: 6,
              md: 2
            }}>
            <CardAddAction>
              <CardActionArea
                sx={{
                  width: "100%",
                  height: "100%",
                  minHeight: "inherit",
                  px: 1,
                  py: 0,
                  gap: 0.75,
                  textAlign: "center",
                }}
                onClick={createNewAccount}
              >
                <AvatarAddWrapper>
                  <AddTwoToneIcon sx={{ fontSize: 18 }} />
                </AvatarAddWrapper>
                <Typography
                  align="center"
                  sx={{ fontSize: "0.82rem", lineHeight: 1.05 }}
                >
                  {u.t("banking_page__wallet_button_create_account")}
                </Typography>
              </CardActionArea>
            </CardAddAction>
          </Grid>
        );
    }

    return result;
  };

  const createNewAccount = () => {
    setShowCreateAccountDialog(true);
  };

  const renderNavigationButton = () => {
    if (window.location.pathname === "/home") {
      return (
        <LockedButton
          startIcon={<AccountBalanceIcon />}
          variant="outlined"
          color="primary"
          onClick={() => u.react.navigate("/banking")}
        >
          {u.t("banking_page__wallet_button_open_banking")}
        </LockedButton>
      );
    } else {
      return (
        <LockedButton
          startIcon={<HomeIcon />}
          variant="outlined"
          color="primary"
          onClick={() => u.react.navigate("/home")}
        >
          {u.t("banking_page__wallet_button_home")}
        </LockedButton>
      );
    }
  };

  return (
    <>
      <Card>
        <TableCardHeader
          title={u.t("banking_page__wallet_title") + " " + (wallet.walletNumber ?? "******")}
          actions={
            <Grid container spacing={1} sx={{ width: { xs: "min-content", sm: "auto" } }}>
              <Grid size={{ xs: 12, sm: "auto" }}>
                <Grid container spacing={1} wrap="nowrap">
                  <Grid>{renderNavigationButton()}</Grid>
                  <Grid>
                    <RefreshButton
                      aria-label={u.t("banking_page__wallet_button_refresh")}
                      onClick={updateWalletInfo}
                    />
                  </Grid>
                </Grid>
              </Grid>
              <Grid size={{ xs: 12, sm: "auto" }}>
                <LockedButton
                  fullWidth={u.isMobile}
                  sx={{ whiteSpace: "nowrap" }}
                  variant="outlined"
                  color="primary"
                  onClick={() => setShowRechargeOrRefundAccountDialog(true)}
                >
                  {u.t("banking_page__wallet_button_recharge_or_refund")}
                </LockedButton>
              </Grid>
            </Grid>
          }
        />
        <Divider />
        <Grid container spacing={0.5}>
          {displayAccounts()}
        </Grid>
      </Card>
      <CustomDialog
        title={u.t("banking_page__wallet_dialog_title_create_account")}
        open={showCreateAccountDialog}
        onClose={() => setShowCreateAccountDialog(false)}
        children={
          <CreateAccountDialogBody
            updateWallet={updateUIWalletInfo}
            closeDialog={() => setShowCreateAccountDialog(false)}
          />
        }
      />
      <CustomDialog
        title={u.t("banking_page__wallet_dialog_title_recharge_or_refund")}
        open={showRechargeOrRefundAccountDialog}
        onClose={() => setShowRechargeOrRefundAccountDialog(false)}
        children={<RechargeOrRefundDialogBody />}
      />
    </>
  );
};

const mapDispatchToProps = (dispatch: any) => {
  return {
    updateWalletInfo: (wallet) => {
      dispatch(updateWalletInfo(wallet));
    },
  };
};

const mapStateToProps = (state: any) => {
  return {
    walletInfo: state.wallet,
  };
};

export default connect(mapStateToProps, mapDispatchToProps)(WalletAccountsInfo);
