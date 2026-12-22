import { ChangeEvent, useRef, useState } from "react";
import {
  Divider,
  Box,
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
import ConfirmationNumberIcon from "@mui/icons-material/ConfirmationNumber";
import { CurrentPagination } from "src/models/base/CurrentPagination";
import React from "react";
import { connect } from "react-redux";
import useUtils from "src/appUtils";
import TableCardHeader from "src/components/TableCardHeader";
import TablePaginationFooter from "src/components/TablePaginationFooter";
import RefreshButton from "src/components/Buttons/RefreshButton";
import RowActionButton from "src/components/RowActionButton";
import { formatMinorUnits } from "src/helpers/money";
import TicketInfoDialogBody from "./TicketInfoDialogBody";
import CustomDialog from "src/components/Dialog";
import LotteryTicket from "src/models/games/lottery/LotteryTicket";
import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import { mapTicketStatusLabel } from "src/mappers/games/lottery/mapTicketStatus";

interface HistoricalTicketsTableProps {
  tickets: LotteryTicket[];
  applyPagination: (page: number, limit: number) => void;
  pagination: CurrentPagination;
  refresh: () => void;
}

const HistoricalTicketsTable = (props: HistoricalTicketsTableProps) => {
  const u = useUtils();
  const theme = useTheme();

  const {
    tickets: tickets,
    applyPagination: applyPagination,
    pagination: pagination,
    refresh: refresh,
  } = props;
  const applyPaginationRef = useRef(applyPagination);
  applyPaginationRef.current = applyPagination;

  const [page, setPage] = useState<number>(0);
  const [limit, setLimit] = useState<number>(10);
  const [showInfoDialog, setShowInfoDialog] = useState<boolean>(false);
  const [selectedTicket, setSelectedTicket] = useState<LotteryTicket>();

  React.useEffect(() => {
    applyPaginationRef.current(page, limit);
  }, [page, limit]);

  const handlePageChange = (event: any, newPage: number): void => {
    setPage(newPage);
  };

  const handleLimitChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setLimit(parseInt(event.target.value));
  };

  const renderTicketInfo = (ticket: LotteryTicket): React.ReactElement => {
    {
      return (
        <TableRow hover key={`${ticket.drawNumber}-${ticket.ticketNumber}`}>
          <TableCell align="center">{ticket.drawNumber}</TableCell>
          <TableCell align="center">{ticket.ticketNumber}</TableCell>
          {!u.isMobile && (
            <TableCell align="center">
              {formatMinorUnits(ticket.amount, CurrencySymbolsMap[ticket.currency])}
            </TableCell>
          )}
          <TableCell align="center">
            {mapTicketStatusLabel(u, ticket.status)}
          </TableCell>
          <TableCell align="center">
            <RowActionButton
              tone="info"
              icon={<InfoIcon fontSize="small" />}
              aria-label={u.t("lottery:ticket_info_table_action_info")}
              tooltip={u.t("lottery:ticket_info_table_action_info")}
              onClick={() => {
                setSelectedTicket(ticket);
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
        title={u.t("lottery:ticket_info_table_title")}
        actions={<RefreshButton aria-label={"Refresh tickets"} onClick={refresh} />}
      />
      <Divider />
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell align="center">
                {u.t("lottery:ticket_info_table_draw_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("lottery:ticket_info_table_ticket_number_column")}
              </TableCell>
              {!u.isMobile && (
                <TableCell align="center">
                  {u.t("lottery:ticket_info_table_amount_column")}
                </TableCell>
              )}
              <TableCell align="center">
                {u.t("lottery:ticket_info_table_status_column")}
              </TableCell>
              <TableCell align="center">
                {u.t("table_actions_column")}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {tickets.length > 0 ? (
              tickets.map(renderTicketInfo)
            ) : (
              <TableRow>
                <TableCell colSpan={u.isMobile ? 4 : 5}>
                  <Box
                    sx={{
                      minHeight: 190,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      textAlign: "center",
                      py: 3,
                    }}
                  >
                    <ConfirmationNumberIcon sx={{ mb: 1, fontSize: 34, color: theme.palette.primary.main }} />
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>
                      {u.t("lottery:arena_empty_tickets_title")}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {u.t("lottery:arena_empty_tickets_description")}
                    </Typography>
                  </Box>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={pagination.totalItemsCount}
        page={page}
        rowsPerPage={limit}
        rowsPerPageOptions={[10, 15, 30]}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleLimitChange}
      />
      <CustomDialog
        title={u.t("lottery:ticket_info_dialog_title")}
        open={showInfoDialog}
        onClose={() => setShowInfoDialog(false)}
        children={
          <TicketInfoDialogBody
            isDialogOpen={showInfoDialog}
            closeDialog={() => setShowInfoDialog(false)}
            selectedTicket={selectedTicket}
          />
        }
      />
    </Card>
  );
};

const mapStateToProps = (state: any) => {
  return {};
};

export default connect(mapStateToProps)(HistoricalTicketsTable);
