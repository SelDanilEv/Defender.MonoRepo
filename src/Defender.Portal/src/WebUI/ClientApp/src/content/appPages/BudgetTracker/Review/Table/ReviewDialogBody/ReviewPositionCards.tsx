import { Card, CardContent, Grid, MenuItem, Typography } from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";

import useUtils from "src/appUtils";
import LockedChipList from "src/components/LockedComponents/LockedChipList/LockedChipList";
import LockedIconButton from "src/components/LockedComponents/LockedIconButtons/LockedIconButton";
import LockedSelect from "src/components/LockedComponents/LockedSelect/LockedSelect";
import LockedTextField from "src/components/LockedComponents/LockedTextField/LockedTextField";
import TagChip from "src/components/TagChip";
import { sortTags } from "src/helpers/tags";
import { BudgetTrackerAvailableCurrencies } from "src/models/shared/Currency";

import { formatPositionLabel } from "../../../positionLabel";
import { amountToShow, parseAmountInput } from "./reviewAmount";
import { ReviewPositionsTableProps } from "./ReviewPositionsTable";
import { ReviewRow, getPreviousAmount } from "./reviewRows";

const ReviewPositionCards = (props: ReviewPositionsTableProps) => {
  const u = useUtils();

  const {
    rows,
    previousAmounts,
    isAdvancedMode,
    disabled,
    onRowChange,
    onDeleteRequest,
    registerAmountInput,
    onAmountEnter,
  } = props;

  const amountLabel = u.t("budgetTracker:review_dialog_position_amount_label");

  const renderPreviousAmount = (row: ReviewRow): string => {
    const previousAmount = getPreviousAmount(previousAmounts, row);
    return previousAmount === undefined ? "" : amountToShow(previousAmount);
  };

  const renderCard = (row: ReviewRow) => (
    <Grid key={row.rowId} size={12}>
      <Card variant="outlined">
        <CardContent>
          <Grid container spacing={1}>
            <Grid size={12}>
              {isAdvancedMode ? (
                <LockedTextField
                  fullWidth
                  disabled={disabled}
                  size="small"
                  variant="standard"
                  value={row.name}
                  onChange={(e) => onRowChange(row.rowId, "name", e.target.value)}
                  slotProps={{
                    htmlInput: {
                      "aria-label": u.t("budgetTracker:positions_table_name_column"),
                    },
                  }}
                />
              ) : (
                <Typography variant="subtitle1">
                  {formatPositionLabel(row.name, row.orderPriority)}
                </Typography>
              )}
            </Grid>
            <Grid size={12}>
              {isAdvancedMode ? (
                <LockedSelect
                  disabled={disabled}
                  fullWidth
                  size="small"
                  variant="standard"
                  value={row.currency}
                  onChange={(e) =>
                    onRowChange(row.rowId, "currency", e.target.value)
                  }
                >
                  {BudgetTrackerAvailableCurrencies.map((currency) => (
                    <MenuItem key={currency} value={currency}>
                      {currency}
                    </MenuItem>
                  ))}
                </LockedSelect>
              ) : (
                <Typography variant="body2">{row.currency}</Typography>
              )}
            </Grid>
            <Grid size={12}>
              <LockedTextField
                fullWidth
                disabled={disabled}
                size="small"
                variant="standard"
                value={amountToShow(row.amount)}
                inputRef={(element: HTMLInputElement | null) =>
                  registerAmountInput(row.rowId, element)
                }
                onChange={(e) => {
                  const parsedAmount = parseAmountInput(e.target.value);
                  if (parsedAmount !== undefined) {
                    onRowChange(row.rowId, "amount", parsedAmount);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onAmountEnter(row.rowId);
                  }
                }}
                slotProps={{ htmlInput: { "aria-label": amountLabel } }}
              />
            </Grid>
            <Grid size={12}>
              <Typography variant="body2" color="text.secondary">
                {renderPreviousAmount(row)}
              </Typography>
            </Grid>
            <Grid size={12}>
              {isAdvancedMode ? (
                <LockedChipList
                  disabled={disabled}
                  fullWidth
                  variant="standard"
                  splitOnWhitespace
                  initialChips={row.tags}
                  onChange={(tags) => onRowChange(row.rowId, "tags", tags)}
                  slotProps={{ htmlInput: { "aria-label": u.t("budgetTracker:positions_dialog_tags_label") } }}
                />
              ) : (
                sortTags(row.tags).map((tag, index) => (
                  <TagChip
                    sx={{ mr: 0.5, my: 0.25 }}
                    key={`${tag}-${index}`}
                    label={tag}
                    size="small"
                  />
                ))
              )}
            </Grid>
            {isAdvancedMode && (
              <Grid size={12}>
                <LockedIconButton
                  color="error"
                  size="small"
                  disabled={disabled}
                  aria-label={u.t("Delete")}
                  onClick={() => onDeleteRequest(row.rowId)}
                >
                  <DeleteIcon fontSize="small" />
                </LockedIconButton>
              </Grid>
            )}
          </Grid>
        </CardContent>
      </Card>
    </Grid>
  );

  return (
    <Grid container spacing={1} size={12}>
      {rows.length === 0 ? (
        <Grid size={12}>
          <Typography variant="body2" align="center">
            {u.t("budgetTracker:reviews_dialog_no_matches")}
          </Typography>
        </Grid>
      ) : (
        rows.map(renderCard)
      )}
    </Grid>
  );
};

export default ReviewPositionCards;
