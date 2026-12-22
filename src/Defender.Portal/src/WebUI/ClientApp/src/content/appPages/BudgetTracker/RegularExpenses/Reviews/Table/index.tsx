import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  Card,
  Chip,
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
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import CustomDialog from "src/components/Dialog";
import { compactIconButtonLayout } from "src/components/Buttons/buttonLayouts";
import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import DefaultTableConsts from "src/consts/DefaultTableConsts";
import type { CurrentPagination } from "src/models/base/CurrentPagination";
import type { PaginationRequest } from "src/models/base/PaginationRequest";
import type { RegularExpenseReview } from "src/models/budgetTracker/regularExpenses";
import { DialogMode, OpenDialog } from "src/models/shared/DialogMode";

import ReviewDialog from "../ReviewDialog";
import {
  calculateReviewTotalMonthlyMajor,
  resolveReviewDisplayCurrency,
} from "../reviewData";

interface ReviewsTableProps {
  reviews: RegularExpenseReview[];
  pagination: CurrentPagination;
  applyPagination: (page: number, pageSize: number) => void;
  refresh: () => void;
  displayCurrency?: string;
}

const ReviewsTable = ({
  reviews,
  pagination,
  applyPagination,
  refresh,
  displayCurrency,
}: ReviewsTableProps) => {
  const u = useUtils();
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;
  const [tablePagination, setTablePagination] = useState<PaginationRequest>({
    page: DefaultTableConsts.DefaultPage,
    pageSize: DefaultTableConsts.DefaultPageSize,
  });
  const [selectedReview, setSelectedReview] = useState<RegularExpenseReview>();
  const [dialogMode, setDialogMode] = useState<DialogMode>(DialogMode.Hide);

  useEffect(() => {
    applyPaginationRef.current(tablePagination.page, tablePagination.pageSize);
  }, [tablePagination]);

  const closeDialog = () => {
    setDialogMode(DialogMode.Hide);
    setSelectedReview(undefined);
    refresh();
  };

  return (
    <Card>
      <TableCardHeader
        title={u.t("budgetTracker:regular_expenses_create_review")}
        actions={
          <>
            <LockedButton
              aria-label={u.t("budgetTracker:regular_expenses_create_review")}
              sx={{ ...compactIconButtonLayout, mr: 1 }}
              variant="outlined"
              color="success"
              onClick={() => {
                setSelectedReview(undefined);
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
        <Table aria-label={u.t("budgetTracker:regular_expenses_create_review")}>
          <TableHead><TableRow>
            <TableCell>{u.t("budgetTracker:regular_expenses_month_column")}</TableCell>
            <TableCell>{u.t("budgetTracker:regular_expenses_total_column")}</TableCell>
            {!u.isMobile && <TableCell>{u.t("budgetTracker:regular_expenses_count_column")}</TableCell>}
            <TableCell align="center">{u.t("table_actions_column")}</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {reviews.length === 0 ? (
              <TableRow><TableCell colSpan={u.isMobile ? 3 : 4} align="center"><Typography color="text.secondary" sx={{ py: 2 }}>{u.t("budgetTracker:regular_expenses_no_reviews")}</Typography></TableCell></TableRow>
            ) : reviews.map((review) => {
              const currency = resolveReviewDisplayCurrency(review, displayCurrency);
              const total = calculateReviewTotalMonthlyMajor(review, displayCurrency);
              const formattedTotal = total.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });
              return (
                <TableRow hover key={review.id}>
                  <TableCell><Typography sx={{ fontWeight: "bold" }}>{review.month.slice(0, 7)}</Typography></TableCell>
                  <TableCell><Chip label={`${formattedTotal} ${CurrencySymbolsMap[currency] || currency}`} size="small" /></TableCell>
                  {!u.isMobile && <TableCell>{review.expenses.length}</TableCell>}
                  <TableCell align="center">
                    <RowActionButton
                      tone="warning"
                      icon={<EditNoteIcon fontSize="small" />}
                      aria-label={`${u.t("Update")} ${review.month.slice(0, 7)}`}
                      onClick={() => {
                        setSelectedReview(review);
                        setDialogMode(DialogMode.Update);
                      }}
                    />
                    <RowActionButton
                      tone="error"
                      icon={<DeleteIcon fontSize="small" />}
                      aria-label={`${u.t("Delete")} ${review.month.slice(0, 7)}`}
                      onClick={() => {
                        setSelectedReview(review);
                        setDialogMode(DialogMode.Delete);
                      }}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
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
        title={u.t("budgetTracker:regular_expenses_create_review")}
        fullScreen
        open={OpenDialog(dialogMode)}
        onClose={() => { setDialogMode(DialogMode.Hide); setSelectedReview(undefined); }}
        disableBackdropClick={dialogMode !== DialogMode.Create}
        children={<ReviewDialog dialogMode={dialogMode} inputModel={selectedReview} closeDialog={closeDialog} />}
      />
    </Card>
  );
};

export default ReviewsTable;
