import { Grid } from "@mui/material";
import { format } from "date-fns";
import { connect } from "react-redux";

import useUtils from "src/appUtils";
import DetailRow from "src/components/DetailRow";
import SectionDivider from "src/components/SectionDivider";
import { dialogBodySx } from "src/components/Dialog/layout";
import { formatMinorUnits } from "src/helpers/money";
import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import DateLocales from "src/consts/DateLocales";
import mapTransactionPurpose from "src/mappers/banking/mapTransactionPurpose";
import mapTransactionStatus from "src/mappers/banking/mapTransactionStatus";
import mapTransactionType from "src/mappers/banking/mapTransactionType";
import Transaction from "src/models/banking/Transaction";

const TransactionInfoDialogBody = (props: any) => {
  const u = useUtils();

  const { currentLanguage, selectedTransaction: transaction } = props as {
    currentLanguage: string;
    selectedTransaction: Transaction;
  };

  if (!transaction) return <></>;

  const transactionPurpose = mapTransactionPurpose(
    u,
    transaction.transactionPurpose
  );

  return (
    <Grid
      container
      spacing={3}
      sx={dialogBodySx}>
      {transaction.transactionId && (
        <>
          <Grid
            size={{
              xs: 12,
              sm: 12
            }}>
            {transaction.transactionId}
          </Grid>
        </>
      )}
      {transactionPurpose && (
        <>
          <SectionDivider />
          <Grid
            size={{
              xs: 12,
              sm: 12
            }}>
            {transactionPurpose}
          </Grid>
          <SectionDivider />
        </>
      )}
      {transaction.transactionType && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_type_label")}
            value={mapTransactionType(u, transaction.transactionType)}
          />
        </>
      )}
      {transaction.transactionStatus && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_status_label")}
            value={mapTransactionStatus(u, transaction.transactionStatus)}
          />
        </>
      )}
      {transaction.fromWallet > 0 && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_from_label")}
            value={transaction.fromWallet}
          />
        </>
      )}
      {transaction.toWallet > 0 && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_to_label")}
            value={transaction.toWallet}
          />
        </>
      )}
      {transaction.amount && transaction.currency && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_amount_label")}
            value={formatMinorUnits(transaction.amount, CurrencySymbolsMap[transaction.currency])}
          />
        </>
      )}
      {transaction.utcTransactionDate && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("banking_page__trans_info_dialog_date_label")}
            value={format(new Date(transaction.utcTransactionDate), "dd MMMM yyyy  hh:mm", { locale: DateLocales[currentLanguage] })}
          />
          <SectionDivider />
        </>
      )}
      {transaction.comment && (
        <>
          <SectionDivider />
          <Grid
            size={{
              xs: 12,
              sm: 12
            }}>
            {u.t("banking_page__trans_info_dialog_comment_label")}:
            {"  " + transaction.comment}
          </Grid>
          <SectionDivider />
        </>
      )}
    </Grid>
  );
};

const mapStateToProps = (state: any) => {
  return {
    currentLanguage: state.session.language,
  };
};

export default connect(mapStateToProps)(TransactionInfoDialogBody);
