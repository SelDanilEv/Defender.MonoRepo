import { ChangeEvent, useEffect, useRef, useState } from "react";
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
} from "@mui/material";
import { connect } from "react-redux";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditNoteIcon from "@mui/icons-material/EditNote";
import { format } from "date-fns";

import { CurrentPagination } from "src/models/base/CurrentPagination";
import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import CustomDialog from "src/components/Dialog";
import { PaginationRequest } from "src/models/base/PaginationRequest";
import {
  BudgetReview,
  BudgetReviewedPosition,
} from "src/models/budgetTracker/BudgetReview";
import { DialogMode, OpenDialog } from "src/models/shared/DialogMode";
import apiUrls from "src/api/apiUrls";
import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import DefaultTableConsts from "src/consts/DefaultTableConsts";

import CurrencyTotalChips from "../../CurrencyTotalChips";
import ReviewDialogBody from "./ReviewDialogBody";
import {
  findPreviousPositions,
  selectNewReviewPreviousPositions,
  totalsByCurrency,
} from "./ReviewDialogBody/reviewRows";

interface ReviewsTableProps {
  reviews: BudgetReview[];
  applyPagination: (page: number, limit: number) => void;
  pagination: CurrentPagination;
  refresh: () => void;
}

const ReviewsTable = (props: ReviewsTableProps) => {
  const u = useUtils();

  const {
    reviews: reviews,
    applyPagination: applyPagination,
    pagination: pagination,
    refresh: refresh,
  } = props;
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;

  const [tablePagination, setTablePagination] = useState<PaginationRequest>({
    page: DefaultTableConsts.DefaultPage,
    pageSize: DefaultTableConsts.DefaultPageSize,
  });

  const [reviewToUpdate, setModelToUpdate] = useState<BudgetReview>();
  const [dialogMode, setDialogMode] = useState<DialogMode>(DialogMode.Hide);
  const [previousPositions, setPreviousPositions] = useState<
    BudgetReviewedPosition[]
  >([]);

  useEffect(() => {
    applyPaginationRef.current(tablePagination.page, tablePagination.pageSize);
  }, [tablePagination]);

  const handlePageChange = (event: any, newPage: number): void => {
    setTablePagination({ ...tablePagination, page: newPage });
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTablePagination({ page: 0, pageSize: parseInt(event.target.value) });
  };

  const setReviewTemplateAndShowDialog = () => {
    const url = `${apiUrls.budgetTracker.getReviewTemplate}`;

    let review: BudgetReview = undefined;

    APICallWrapper({
      url: url,
      options: {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      },
      utils: u,
      onSuccess: async (response) => {
        review = await response.json();

        setModelToUpdate(review);
        setPreviousPositions(
          selectNewReviewPreviousPositions(
            tablePagination.page,
            reviews,
            review.positions
          )
        );
        setDialogMode(DialogMode.Update);
      },
      onFailure: async (response) => {},
      showError: true,
    });
  };

  const renderRowInfo = (model: BudgetReview): React.ReactElement => {
    {
      return (
        <TableRow hover key={model.id}>
          <TableCell align="center">
            <Typography
              variant="body1"
              gutterBottom
              noWrap
              sx={{
                fontWeight: "bold",
                color: "text.primary"
              }}>
              {model.date && format(new Date(model.date), "MM.dd.yyyy")}
            </Typography>
          </TableCell>
          <TableCell align="center">
            <Typography
              variant="body1"
              gutterBottom
              noWrap
              sx={{
                fontWeight: "bold",
                color: "text.primary"
              }}>
              <CurrencyTotalChips totals={totalsByCurrency(model.positions)} sx={{ mx: 0.5 }} />
            </Typography>
          </TableCell>
          {u.isMobile ? null : (
            <TableCell align="center">
              <Typography
                variant="body1"
                gutterBottom
                sx={{
                  fontWeight: "bold",
                  color: "text.primary"
                }}>
                {model.positions.length}
              </Typography>
            </TableCell>
          )}
          <TableCell align="center">
            <RowActionButton
              tone="warning"
              icon={<EditNoteIcon fontSize="small" />}
              aria-label={`${u.t("Update")} ${model.date && format(new Date(model.date), "MM.dd.yyyy")}`}
              onClick={() => {
                setModelToUpdate(model);
                setPreviousPositions(findPreviousPositions(reviews, model.id));
                setDialogMode(DialogMode.Update);
              }}
            />
            <RowActionButton
              tone="error"
              icon={<DeleteIcon fontSize="small" />}
              aria-label={`${u.t("Delete")} ${model.date && format(new Date(model.date), "MM.dd.yyyy")}`}
              onClick={() => {
                setModelToUpdate(model);
                setPreviousPositions([]);
                setDialogMode(DialogMode.Delete);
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
        title={u.t("budgetTracker:reviews_table_title")}
        actions={
          <>
            <LockedButton
              aria-label={u.t("budgetTracker:reviews_dialog_title")}
              sx={{ mr: "1em" }}
              variant="outlined"
              color="success"
              onClick={setReviewTemplateAndShowDialog}
            >
              <AddIcon />
            </LockedButton>
            <RefreshButton aria-label={u.t("Refresh")} onClick={refresh} />
          </>
        }
      />
      <Divider />
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell align="center">
                {u.t("budgetTracker:reviews_table_date_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("budgetTracker:reviews_table_total_column")}
              </TableCell>
              {u.isMobile ? null : (
                <TableCell align="center">
                  {u.t("budgetTracker:reviews_table_positions_count_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("table_actions_column")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{reviews.map(renderRowInfo)}</TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={pagination.totalItemsCount}
        page={tablePagination.page}
        rowsPerPage={tablePagination.pageSize}
        rowsPerPageOptions={[10, 25, 50, 100]}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleLimitChange}
      />
      <CustomDialog
        title={u.t("budgetTracker:reviews_dialog_title")}
        open={OpenDialog(dialogMode)}
        onClose={() => {
          setDialogMode(DialogMode.Hide);
          setModelToUpdate({} as BudgetReview);
        }}
        disableBackdropClick={true}
        fullScreen
        contentLayout="fullHeight"
        children={
          <ReviewDialogBody
            closeDialog={() => {
              setDialogMode(DialogMode.Hide);
              refresh();
            }}
            inputModel={reviewToUpdate}
            previousPositions={previousPositions}
            dialogMode={dialogMode}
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

export default connect(mapStateToProps)(ReviewsTable);
