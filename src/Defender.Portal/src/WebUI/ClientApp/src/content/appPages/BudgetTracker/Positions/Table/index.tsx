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
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import EditNoteIcon from "@mui/icons-material/EditNote";
import { connect } from "react-redux";

import { CurrentPagination } from "src/models/base/CurrentPagination";
import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import CustomDialog from "src/components/Dialog";
import { PaginationRequest } from "src/models/base/PaginationRequest";
import { BudgetPosition } from "src/models/budgetTracker/BudgetPositions";
import { DialogMode, OpenDialog } from "src/models/shared/DialogMode";
import { compactIconButtonLayout } from "src/components/Buttons/buttonLayouts";
import { BudgetTrackerAvailableCurrencies } from "src/models/shared/Currency";
import DefaultTableConsts from "src/consts/DefaultTableConsts";
import TagChip from "src/components/TagChip";
import { sortTags } from "src/helpers/tags";
import { formatPositionLabel } from "../../positionLabel";

import PositionDialogBody from "./PositionDialogBody";

interface PositionsTableProps {
  positions: BudgetPosition[];
  applyPagination: (page: number, limit: number) => void;
  pagination: CurrentPagination;
  refresh: () => void;
}

const DefaultPosition: BudgetPosition = {
  id: "",
  name: "",
  tags: [],
  currency: BudgetTrackerAvailableCurrencies[0],
  orderPriority: 0,
} as BudgetPosition;

const PositionsTable = (props: PositionsTableProps) => {
  const u = useUtils();

  const {
    positions: positions,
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

  const [positionToUpdate, setModelToUpdate] = useState<BudgetPosition>();
  const [dialogMode, setDialogMode] = useState<DialogMode>(DialogMode.Hide);

  useEffect(() => {
    applyPaginationRef.current(tablePagination.page, tablePagination.pageSize);
  }, [tablePagination]);

  const handlePageChange = (event: any, newPage: number): void => {
    setTablePagination({ ...tablePagination, page: newPage });
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setTablePagination({ page: 0, pageSize: parseInt(event.target.value) });
  };

  const generateTags = (tags: string[]): React.ReactElement => {
    return (
      <>
        {sortTags(tags).map((tag, index) => (
          <TagChip sx={{ mx: 0.5, my: 0.2 }} key={`${tag}-${index}`} label={tag} size="small" />
        ))}
      </>
    );
  };

  const renderRowInfo = (model: BudgetPosition): React.ReactElement => {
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
              {formatPositionLabel(model.name, model.orderPriority)}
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
                {generateTags(model.tags)}
              </Typography>
            </TableCell>
          )}
          <TableCell align="center">
            <Typography
              variant="body1"
              gutterBottom
              noWrap
              sx={{
                fontWeight: "bold",
                color: "text.primary"
              }}>
              {model.currency}
            </Typography>
          </TableCell>
          <TableCell align="center">
            <RowActionButton
              tone="warning"
              icon={<EditNoteIcon fontSize="small" />}
              aria-label={`${u.t("Update")} ${model.name}`}
              onClick={() => {
                setModelToUpdate(model);
                setDialogMode(DialogMode.Update);
              }}
            />
            <RowActionButton
              tone="error"
              icon={<DeleteIcon fontSize="small" />}
              aria-label={`${u.t("Delete")} ${model.name}`}
              onClick={() => {
                setModelToUpdate(model);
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
        title={u.t("budgetTracker:positions_table_title")}
        actions={
          <>
            <LockedButton
              aria-label={u.t("budgetTracker:positions_dialog_title")}
              sx={{ ...compactIconButtonLayout, mr: 1 }}
              variant="outlined"
              color="success"
              onClick={() => {
                setModelToUpdate(DefaultPosition);
                setDialogMode(DialogMode.Create);
              }}
            >
              <AddIcon />
            </LockedButton>
            <RefreshButton aria-label={"Refresh positions"} onClick={refresh} />
          </>
        }
      />
      <Divider />
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell align="center">
                {u.t("budgetTracker:positions_table_name_column")}
              </TableCell>
              {u.isMobile ? null : (
                <TableCell align="center">
                  {u.t("budgetTracker:positions_table_tags_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("budgetTracker:positions_table_currency_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("table_actions_column")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{positions.map(renderRowInfo)}</TableBody>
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
        title={u.t("budgetTracker:positions_dialog_title")}
        fullScreen
        open={OpenDialog(dialogMode)}
        onClose={() => {
          setDialogMode(DialogMode.Hide);
          setModelToUpdate(DefaultPosition);
        }}
        children={
          <PositionDialogBody
            closeDialog={() => {
              setDialogMode(DialogMode.Hide);
              refresh();
            }}
            inputModel={positionToUpdate}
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

export default connect(mapStateToProps)(PositionsTable);
