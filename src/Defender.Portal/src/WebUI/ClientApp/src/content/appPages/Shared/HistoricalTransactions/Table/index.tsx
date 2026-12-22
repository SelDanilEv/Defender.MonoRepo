import { ChangeEvent, useRef, useState } from "react";
import { format } from "date-fns";
import {
  Divider,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Typography,
  useTheme,
} from "@mui/material";

import InfoIcon from "@mui/icons-material/Info";
import { CurrentPagination } from "src/models/base/CurrentPagination";
import React from "react";
import { connect } from "react-redux";
import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import { formatMinorUnits } from "src/helpers/money";
import DateLocales from "src/consts/DateLocales";
import TransactionInfoDialogBody from "./TransactionInfoDialogBody";
import CustomDialog from "src/components/Dialog";
import { mapTransactionStatusLabel } from "src/mappers/banking/mapTransactionStatus";
import mapTransactionType from "src/mappers/banking/mapTransactionType";
import Transaction from "src/models/banking/Transaction";

interface HistoricalTransactionsTableProps {
  transactions: Transaction[];
  applyPagination: (page: number, limit: number) => void;
  pagination: CurrentPagination;
  refresh: () => void;
  currentLanguage: string;
  walletNumber: number;
  targetWalletNumber?: number;
}

const HistoricalTransactionsTable = (
  props: HistoricalTransactionsTableProps
) => {
  const u = useUtils();
  const theme = useTheme();

  const {
    transactions: transactions,
    applyPagination: applyPagination,
    pagination: pagination,
    refresh: refresh,
    currentLanguage: currentLanguage,
    walletNumber: userWalletNumber,
  } = props;
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;

  const [page, setPage] = useState<number>(0);
  const [limit, setLimit] = useState<number>(5);
  const [showInfoDialog, setShowInfoDialog] = useState<boolean>(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction>();

  React.useEffect(() => {
    applyPaginationRef.current(page, limit);
  }, [page, limit]);

  const handlePageChange = (event: any, newPage: number): void => {
    setPage(newPage);
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setLimit(parseInt(event.target.value));
  };

  const renderTransactionInfo = (transaction: Transaction): React.ReactElement => {
    {
      const walletNumber = props.targetWalletNumber ?? userWalletNumber;
      const isCredit = transaction.fromWallet === walletNumber;
      const amount = isCredit
        ? formatMinorUnits(-transaction.amount)
        : `+${formatMinorUnits(transaction.amount)}`;

      return (
        <TableRow hover key={transaction.transactionId}>
          <TableCell align="center">
            <Typography
              variant="body1"
              sx={{ fontWeight: "bold" }}
              color="text.primary"
              gutterBottom
              noWrap
            >
              {format(
                new Date(transaction.utcTransactionDate),
                u.isMobile ? "dd.MM" : "dd MMMM yyyy  hh:mm",
                {
                  locale: DateLocales[currentLanguage],
                }
              )}
            </Typography>
          </TableCell>
          {!u.isMobile && (
            <TableCell align="center">
              <Typography
                variant="body1"
                sx={{ fontWeight: "bold" }}
                color="text.primary"
                gutterBottom
                noWrap
              >
                {mapTransactionType(u, transaction.transactionType)}
              </Typography>
            </TableCell>
          )}
          <TableCell align="center">
            <Typography
              variant="body1"
              sx={{ fontWeight: "bold" }}
              color={
                amount[0] == "+"
                  ? theme.colors.success.dark
                  : theme.colors.primary.main
              }
              gutterBottom
              noWrap
            >
              {amount} {transaction.currency}
            </Typography>
          </TableCell>
          <TableCell align="center">
            {mapTransactionStatusLabel(u, transaction.transactionStatus)}
          </TableCell>
          <TableCell align="center">
            <RowActionButton
              tone="info"
              icon={<InfoIcon fontSize="small" />}
              aria-label={u.t("banking_page__trans_info_table_action_info")}
              tooltip={u.t("banking_page__trans_info_table_action_info")}
              onClick={() => {
                setSelectedTransaction(transaction);
                setShowInfoDialog(true);
              }}
            />
          </TableCell>
        </TableRow>
      );
    }
  };

  return (
    <Card>
      <TableCardHeader
        title={u.t("banking_page__trans_info_table_title")}
        actions={<RefreshButton aria-label={u.t("banking_page__wallet_button_refresh")} onClick={refresh} />}
      />
      <Divider />
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell align="center">
                {u.t("banking_page__trans_info_table_date_column")}
              </TableCell>
              {!u.isMobile && (
                <TableCell align="center">
                  {u.t("banking_page__trans_info_table_type_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("banking_page__trans_info_table_amount_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("banking_page__trans_info_table_status_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("table_actions_column")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{transactions.map(renderTransactionInfo)}</TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={pagination.totalItemsCount}
        page={page}
        rowsPerPage={limit}
        rowsPerPageOptions={[5, 10, 25, 30]}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleLimitChange}
      />
      <CustomDialog
        title={u.t("banking_page__trans_info_dialog_title")}
        open={showInfoDialog}
        onClose={() => setShowInfoDialog(false)}
        children={
          <TransactionInfoDialogBody
            isDialogOpen={showInfoDialog}
            closeDialog={() => setShowInfoDialog(false)}
            selectedTransaction={selectedTransaction}
          />
        }
      />
    </Card>
  );
};

const mapStateToProps = (state: any) => {
  return {
    currentLanguage: state.session.language,
    walletNumber: state.wallet.walletNumber,
  };
};

export default connect(mapStateToProps)(HistoricalTransactionsTable);
