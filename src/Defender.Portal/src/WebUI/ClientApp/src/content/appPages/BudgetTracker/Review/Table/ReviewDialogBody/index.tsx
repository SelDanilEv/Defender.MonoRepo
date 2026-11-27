import {
  Box,
  Checkbox,
  DialogContent,
  Divider,
  FormControlLabel,
  Grid,
  Paper,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { connect } from "react-redux";
import { format } from "date-fns";
import dayjs from "dayjs";

import useUtils from "src/appUtils";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import LockedTextField from "src/components/LockedComponents/LockedTextField/LockedTextField";
import { Currency } from "src/models/shared/Currency";
import { DialogMode } from "src/models/shared/DialogMode";
import {
  BudgetReview,
  BudgetReviewedPosition,
} from "src/models/budgetTracker/BudgetReview";
import "src/helpers/dateExtensions";
import LockedDatePicker from "src/components/LockedComponents/LockedDatePicker/LockedDatePicker";
import { GetEntities } from "src/customTypes";
import WarningStatusLabel from "src/components/Label/StatusLabels/Warning";
import ConfirmDialog from "src/components/ConfirmDialog";
import { swapCurrencyTag } from "src/helpers/tags";

import { PublishReview, DeleteReview } from "./actions";
import ReviewPositionCards from "./ReviewPositionCards";
import ReviewPositionsTable from "./ReviewPositionsTable";
import ReviewTotalsFooter from "./ReviewTotalsFooter";
import { reviewContentColumnSx } from "./reviewLayout";
import {
  ReviewRow,
  buildPreviousAmounts,
  createEmptyRow,
  filterRows,
  getNextRowId,
  stripRowIds,
  totalsByCurrency,
  withRowIds,
} from "./reviewRows";

const HorizontalDivider = () => {
  return (
    <Grid
      sx={{
        py: 1
      }}
      size={12}>
      <Divider />
    </Grid>
  );
};

const gridItem = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
} as any;

interface ReviewDialogBodyProps {
  dialogMode: DialogMode;
  inputModel: BudgetReview;
  closeDialog: () => void;
  previousPositions?: BudgetReviewedPosition[];
}

const noPreviousPositions: BudgetReviewedPosition[] = [];

const ReviewDialogBody = (props: ReviewDialogBodyProps) => {
  const u = useUtils();

  const {
    dialogMode,
    inputModel,
    closeDialog,
    previousPositions = noPreviousPositions,
  } = props;

  const [model, setModel] = useState<BudgetReview>(
    inputModel || ({} as BudgetReview)
  );

  const [rows, setRows] = useState<ReviewRow[]>(() =>
    withRowIds(inputModel?.positions ?? [])
  );
  const [rowIdToDelete, setRowIdToDelete] = useState<string>();
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  const [search, setSearch] = useState("");
  const amountInputs = useRef(new Map<string, HTMLInputElement>());

  const previousAmounts = useMemo(
    () => buildPreviousAmounts(previousPositions),
    [previousPositions]
  );

  const isModelValid = model && rows.length > 0;

  useEffect(() => {
    setModel(inputModel);
    setRows(withRowIds(inputModel?.positions ?? []));
    setRowIdToDelete(undefined);
  }, [inputModel]);

  if (dialogMode === DialogMode.Hide || !inputModel) return <></>;

  const updateDate = (date: Date) => {
    setModel((prevState) => {
      const formattedDate = date.toDateOnlyString();

      return { ...prevState, date: formattedDate as any };
    });
  };

  const handleRowChange = (
    rowId: string,
    field: keyof BudgetReviewedPosition,
    value: unknown
  ) => {
    setRows((prevRows) =>
      prevRows.map((row) => {
        if (row.rowId !== rowId) return row;

        if (field === "currency") {
          const currency = value as Currency;
          return {
            ...row,
            currency,
            tags: swapCurrencyTag(row.tags, row.currency, currency),
          };
        }

        return { ...row, [field]: value };
      })
    );
  };

  const handleDeleteRequest = (rowId: string) => {
    setRowIdToDelete(rowId);
  };

  const confirmDelete = () => {
    setRows((prevRows) => prevRows.filter((row) => row.rowId !== rowIdToDelete));
    setRowIdToDelete(undefined);
  };

  const visibleRows = filterRows(rows, search);

  const handleAmountEnter = (rowId: string) => {
    const nextRowId = getNextRowId(
      visibleRows.map((row) => row.rowId),
      rowId
    );
    if (nextRowId !== undefined) {
      amountInputs.current.get(nextRowId)?.focus();
    }
  };

  const registerAmountInput = (
    rowId: string,
    element: HTMLInputElement | null
  ) => {
    if (element) {
      amountInputs.current.set(rowId, element);
    } else {
      amountInputs.current.delete(rowId);
    }
  };

  const renderActionButton = () => {
    switch (dialogMode) {
      case DialogMode.Update:
        return (
          <LockedButton
            fullWidth={u.isMobile}
            disabled={!isModelValid}
            sx={u.isMobile ? { minHeight: 48 } : undefined}
            onClick={() => {
              PublishReview(
                { ...model, positions: stripRowIds(rows) },
                u,
                closeDialog
              );
            }}
            variant="outlined"
          >
            {u.t("Publish")}
          </LockedButton>
        );
      case DialogMode.Delete:
        return (
          <LockedButton
            color="error"
            fullWidth={u.isMobile}
            sx={u.isMobile ? { minHeight: 48 } : undefined}
            onClick={() => {
              DeleteReview(model, u, closeDialog);
            }}
            variant="outlined"
          >
            {u.t("Delete")}
          </LockedButton>
        );
    }

    return <></>;
  };

  const PositionsView = u.isMobile ? ReviewPositionCards : ReviewPositionsTable;

  return (
    <>
      {model && (
        <>
          <Box sx={{ p: 2, width: "100%", boxSizing: "border-box" }}>
            <Grid
              container
              spacing={2}
              sx={{ ...reviewContentColumnSx, alignItems: "center" }}
            >
              <Grid
                container
                spacing={1}
                size={{
                  xs: 12,
                  md: "auto",
                }}
                sx={{ alignItems: "center" }}
              >
                <Grid size={{ xs: 12, sm: "auto" }}>
                  <LockedDatePicker
                    sx={{
                      width: { xs: "100%", sm: 280 },
                      maxWidth: "100%",
                    }}
                    disabled={dialogMode === DialogMode.Delete}
                    label={u.t("budgetTracker:reviews_table_date_column")}
                    value={new Date(model.date) || dayjs().toDate()}
                    onChange={updateDate}
                    maxDate={dayjs().toDate()}
                  />
                </Grid>

                <Grid size="auto">
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={isAdvancedMode}
                        onChange={(e) => setIsAdvancedMode(e.target.checked)}
                      />
                    }
                    labelPlacement="end"
                    label={u.t("budgetTracker:reviews_dialog_advanced_mode_label")}
                  />
                </Grid>
              </Grid>

              <Grid size={{ xs: 12, md: "grow" }}>
                <LockedTextField
                  fullWidth
                  size="small"
                  label={u.t("budgetTracker:reviews_dialog_search_label")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </Grid>
            </Grid>
          </Box>

          <DialogContent
            sx={{
              minHeight: 0,
              overflowX: "hidden",
              fontSize: "1.3em",
              px: 2,
              py: 1,
            }}
          >
            <Grid container spacing={2}>
              <Grid size={12}>
                <PositionsView
                  rows={visibleRows}
                  previousAmounts={previousAmounts}
                  isAdvancedMode={isAdvancedMode}
                  disabled={dialogMode === DialogMode.Delete}
                  onRowChange={handleRowChange}
                  onDeleteRequest={handleDeleteRequest}
                  registerAmountInput={registerAmountInput}
                  onAmountEnter={handleAmountEnter}
                />
                {isAdvancedMode && (
                  <Grid style={gridItem} size={12}>
                    <LockedButton
                      disabled={dialogMode === DialogMode.Delete}
                      color="success"
                      fullWidth={u.isMobile}
                      onClick={() =>
                        setRows((prevRows) => [
                          ...prevRows,
                          createEmptyRow(model.baseCurrency),
                        ])
                      }
                      variant="outlined"
                    >
                      {u.t("budgetTracker:reviews_dialog_add_position_button")}
                    </LockedButton>
                  </Grid>
                )}
              </Grid>

              <Grid size={12}>{HorizontalDivider()}</Grid>

              <Grid container spacing={1} size={12}>
                <Grid style={gridItem} size={12}>
                  <Typography variant="h6" gutterBottom>
                    {u.t("budgetTracker:reviews_dialog_rates_to_label")}
                    {model.baseCurrency}
                  </Typography>
                </Grid>
                {inputModel.date !== model.date && (
                  <Grid style={gridItem} size={12}>
                    <WarningStatusLabel>
                      {u.t("budgetTracker:reviews_dialog_not_valid_rates_label")}
                      {inputModel.date &&
                        format(new Date(inputModel.date), "MM.dd.yyyy")}
                    </WarningStatusLabel>
                  </Grid>
                )}
                {GetEntities(model.rates)
                  .filter(([currency]) => currency !== model.baseCurrency)
                  .map(([currency, rate]) => (
                    <Grid
                      key={currency}
                      size={{
                        xs: 12,
                        sm: 6,
                        md: 4,
                      }}
                    >
                      <Paper style={{ padding: "16px" }}>
                        <Typography variant="body1">
                          {currency}: {rate.toFixed(4)}
                        </Typography>
                      </Paper>
                    </Grid>
                  ))}
              </Grid>
            </Grid>
          </DialogContent>

          <ReviewTotalsFooter totals={totalsByCurrency(rows)}>
            {renderActionButton()}
          </ReviewTotalsFooter>

          <ConfirmDialog
            open={rowIdToDelete !== undefined}
            title={u.t("budgetTracker:reviews_dialog_delete_position_title")}
            message={u.t("budgetTracker:reviews_dialog_delete_position_message")}
            confirmLabel={u.t("Delete")}
            cancelLabel={u.t("Cancel")}
            onConfirm={confirmDelete}
            onCancel={() => setRowIdToDelete(undefined)}
          />
        </>
      )}
    </>
  );
};

const mapStateToProps = (state: any) => {
  return {
    currentLanguage: state.session.language,
  };
};

export default connect(mapStateToProps)(ReviewDialogBody);
