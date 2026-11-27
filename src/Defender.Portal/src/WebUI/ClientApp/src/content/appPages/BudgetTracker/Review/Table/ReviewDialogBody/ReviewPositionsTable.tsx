import {
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";

import useUtils from "src/appUtils";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import LockedChipList from "src/components/LockedComponents/LockedChipList/LockedChipList";
import LockedSelect from "src/components/LockedComponents/LockedSelect/LockedSelect";
import LockedTextField from "src/components/LockedComponents/LockedTextField/LockedTextField";
import TagChip from "src/components/TagChip";
import { sortTags } from "src/helpers/tags";
import { BudgetReviewedPosition } from "src/models/budgetTracker/BudgetReview";
import { BudgetTrackerAvailableCurrencies } from "src/models/shared/Currency";

import { formatPositionLabel } from "../../../positionLabel";
import { amountToShow, parseAmountInput } from "./reviewAmount";
import { reviewContentColumnSx } from "./reviewLayout";
import { PreviousAmounts, ReviewRow, getPreviousAmount } from "./reviewRows";

const columnWidths = {
  normal: ["28%", "9%", "17%", "17%", "29%"],
  advanced: ["24%", "9%", "16%", "15%", "28%", "8%"],
};

const compactCellSx = { px: 1, py: 0.75, overflowWrap: "anywhere" };
const compactActionCellSx = { ...compactCellSx, px: 0 };

export interface ReviewPositionsTableProps {
  rows: ReviewRow[];
  previousAmounts: PreviousAmounts;
  isAdvancedMode: boolean;
  disabled: boolean;
  onRowChange: (
    rowId: string,
    field: keyof BudgetReviewedPosition,
    value: unknown
  ) => void;
  onDeleteRequest: (rowId: string) => void;
  registerAmountInput: (rowId: string, element: HTMLInputElement | null) => void;
  onAmountEnter: (rowId: string) => void;
}

const ReviewPositionsTable = (props: ReviewPositionsTableProps) => {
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

  const columnCount = isAdvancedMode ? 6 : 5;
  const activeColumnWidths = isAdvancedMode
    ? columnWidths.advanced
    : columnWidths.normal;
  const amountLabel = u.t("budgetTracker:review_dialog_position_amount_label");

  const renderPreviousAmount = (row: ReviewRow): string => {
    const previousAmount = getPreviousAmount(previousAmounts, row);
    return previousAmount === undefined ? "" : amountToShow(previousAmount);
  };

  const renderRow = (row: ReviewRow) => (
    <TableRow hover key={row.rowId}>
      <TableCell sx={compactCellSx}>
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
          <Typography variant="body2">
            {formatPositionLabel(row.name, row.orderPriority)}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={compactCellSx}>
        {isAdvancedMode ? (
          <LockedSelect
            disabled={disabled}
            size="small"
            variant="standard"
            value={row.currency}
            onChange={(e) => onRowChange(row.rowId, "currency", e.target.value)}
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
      </TableCell>
      <TableCell sx={compactCellSx}>
        <LockedTextField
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
      </TableCell>
      <TableCell sx={compactCellSx}>{renderPreviousAmount(row)}</TableCell>
      <TableCell sx={compactCellSx}>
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
              sx={{ mx: 0.25, my: 0.25 }}
              key={`${tag}-${index}`}
              label={tag}
              size="small"
            />
          ))
        )}
      </TableCell>
      {isAdvancedMode && (
        <TableCell sx={compactActionCellSx}>
          <LockedButton
            color="error"
            size="small"
            disabled={disabled}
            onClick={() => onDeleteRequest(row.rowId)}
            variant="outlined"
            sx={{ width: "100%", minWidth: 40, minHeight: 48 }}
          >
            {u.t("X")}
          </LockedButton>
        </TableCell>
      )}
    </TableRow>
  );

  return (
    <TableContainer
      sx={{
        ...reviewContentColumnSx,
        overflow: "visible",
      }}
    >
      <Table size="small" stickyHeader sx={{ tableLayout: "fixed", width: "100%" }}>
        <colgroup>
          {activeColumnWidths.map((width, index) => (
            <col key={`${index}-${width}`} style={{ width }} />
          ))}
        </colgroup>
        <TableHead>
          <TableRow>
            <TableCell sx={compactCellSx}>{u.t("budgetTracker:positions_table_name_column")}</TableCell>
            <TableCell sx={compactCellSx}>
              {u.t("budgetTracker:positions_table_currency_column")}
            </TableCell>
            <TableCell sx={compactCellSx}>{amountLabel}</TableCell>
            <TableCell sx={compactCellSx}>
              {u.t("budgetTracker:reviews_dialog_previous_amount_column")}
            </TableCell>
            <TableCell sx={compactCellSx}>{u.t("budgetTracker:positions_table_tags_column")}</TableCell>
            {isAdvancedMode && (
              <TableCell
                sx={compactCellSx}
                aria-label={u.t("budgetTracker:reviews_dialog_delete_column")}
              />
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columnCount} align="center" sx={compactCellSx}>
                {u.t("budgetTracker:reviews_dialog_no_matches")}
              </TableCell>
            </TableRow>
          ) : (
            rows.map(renderRow)
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

export default ReviewPositionsTable;
