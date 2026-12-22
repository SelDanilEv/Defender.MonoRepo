import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  Card,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditNoteIcon from "@mui/icons-material/EditNote";

import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import { formatMinorUnits } from "src/helpers/money";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import CustomDialog from "src/components/Dialog";
import { compactIconButtonLayout } from "src/components/Buttons/buttonLayouts";
import DefaultTableConsts from "src/consts/DefaultTableConsts";
import type { CurrentPagination } from "src/models/base/CurrentPagination";
import type { PaginationRequest } from "src/models/base/PaginationRequest";
import { BudgetTrackerAvailableCurrencies } from "src/models/shared/Currency";
import {
  RegularExpenseType,
  type RegularExpense,
} from "src/models/budgetTracker/regularExpenses";
import { DialogMode, OpenDialog } from "src/models/shared/DialogMode";

import ExpenseDialog from "../ExpenseDialog";

interface ExpensesTableProps {
  expenses: RegularExpense[];
  pagination: CurrentPagination;
  applyPagination: (page: number, pageSize: number) => void;
  refresh: () => void;
}

const emptyExpense: RegularExpense = {
  id: "",
  name: "",
  type: RegularExpenseType.Regular,
  currency: BudgetTrackerAvailableCurrencies[0],
  defaultAmount: 0,
  orderPriority: 0,
};

const typeLabelKey = (type: RegularExpenseType): string =>
  type === RegularExpenseType.Subscription
    ? "budgetTracker:regular_expenses_type_subscription"
    : type === RegularExpenseType.Annual
      ? "budgetTracker:regular_expenses_type_annual"
      : "budgetTracker:regular_expenses_type_regular";

const ExpensesTable = ({ expenses, pagination, applyPagination, refresh }: ExpensesTableProps) => {
  const u = useUtils();
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;
  const [tablePagination, setTablePagination] = useState<PaginationRequest>({
    page: DefaultTableConsts.DefaultPage,
    pageSize: DefaultTableConsts.DefaultPageSize,
  });
  const [selectedExpense, setSelectedExpense] = useState<RegularExpense>(emptyExpense);
  const [dialogMode, setDialogMode] = useState<DialogMode>(DialogMode.Hide);

  useEffect(() => {
    applyPaginationRef.current(tablePagination.page, tablePagination.pageSize);
  }, [tablePagination]);

  const closeDialog = () => {
    setDialogMode(DialogMode.Hide);
    refresh();
  };

  return (
    <Card>
      <TableCardHeader
        title={u.t("budgetTracker:regular_expenses_table_title")}
        actions={
          <>
            <LockedButton
              aria-label={u.t("budgetTracker:regular_expenses_dialog_title")}
              sx={{ ...compactIconButtonLayout, mr: 1 }}
              variant="outlined"
              color="success"
              onClick={() => {
                setSelectedExpense(emptyExpense);
                setDialogMode(DialogMode.Create);
              }}
            >
              <AddIcon />
            </LockedButton>
            <RefreshButton aria-label={u.t("Refresh")} onClick={refresh} />
          </>
        }
      />
      <Divider />
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table aria-label={u.t("budgetTracker:regular_expenses_table_title")}>
          <TableHead>
            <TableRow>
              <TableCell>{u.t("budgetTracker:regular_expenses_name_column")}</TableCell>
              {!u.isMobile && <TableCell>{u.t("budgetTracker:regular_expenses_type_column")}</TableCell>}
              <TableCell>{u.t("budgetTracker:regular_expenses_default_amount_column")}</TableCell>
              {!u.isMobile && <TableCell>{u.t("budgetTracker:regular_expenses_priority_column")}</TableCell>}
              <TableCell align="center">{u.t("table_actions_column")}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {expenses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={u.isMobile ? 3 : 5} align="center">
                  <Typography color="text.secondary" sx={{ py: 2 }}>
                    {u.t("budgetTracker:regular_expenses_no_expenses")}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : expenses.map((expense) => (
              <TableRow hover key={expense.id}>
                <TableCell>
                  <Typography sx={{ fontWeight: "bold" }} noWrap>{expense.name}</Typography>
                </TableCell>
                {!u.isMobile && (
                  <TableCell>{u.t(typeLabelKey(expense.type))}</TableCell>
                )}
                <TableCell>
                  <Typography component="span">{formatMinorUnits(expense.defaultAmount, expense.currency)}</Typography>
                  {expense.type === RegularExpenseType.Annual && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {u.t("budgetTracker:regular_expenses_monthly_contribution_column")}: {formatMinorUnits(expense.defaultAmount / 12, expense.currency)}
                    </Typography>
                  )}
                </TableCell>
                {!u.isMobile && <TableCell>{expense.orderPriority}</TableCell>}
                <TableCell align="center">
                  <RowActionButton
                    tone="warning"
                    icon={<EditNoteIcon fontSize="small" />}
                    aria-label={`${u.t("Update")} ${expense.name}`}
                    onClick={() => {
                      setSelectedExpense(expense);
                      setDialogMode(DialogMode.Update);
                    }}
                  />
                  <RowActionButton
                    tone="error"
                    icon={<DeleteIcon fontSize="small" />}
                    aria-label={`${u.t("Delete")} ${expense.name}`}
                    onClick={() => {
                      setSelectedExpense(expense);
                      setDialogMode(DialogMode.Delete);
                    }}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={pagination.totalItemsCount}
        page={tablePagination.page}
        rowsPerPage={tablePagination.pageSize}
        rowsPerPageOptions={[10, 25, 50, 100]}
        onPageChange={(_event, page) => setTablePagination((current) => ({ ...current, page }))}
        onRowsPerPageChange={(event: ChangeEvent<HTMLInputElement>) => setTablePagination({ page: 0, pageSize: parseInt(event.target.value, 10) })}
      />
      <CustomDialog
        title={u.t("budgetTracker:regular_expenses_dialog_title")}
        fullScreen
        open={OpenDialog(dialogMode)}
        onClose={() => setDialogMode(DialogMode.Hide)}
        children={<ExpenseDialog dialogMode={dialogMode} inputModel={selectedExpense} closeDialog={closeDialog} />}
      />
    </Card>
  );
};

export default ExpensesTable;
