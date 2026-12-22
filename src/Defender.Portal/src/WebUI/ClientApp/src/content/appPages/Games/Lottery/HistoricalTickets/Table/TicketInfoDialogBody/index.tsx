import { Grid } from "@mui/material";
import { connect } from "react-redux";

import useUtils from "src/appUtils";
import DetailRow from "src/components/DetailRow";
import SectionDivider from "src/components/SectionDivider";
import { dialogBodySx } from "src/components/Dialog/layout";
import { formatMinorUnits } from "src/helpers/money";
import CurrencySymbolsMap from "src/consts/CurrencySymbolsMap";
import mapTicketStatus from "src/mappers/games/lottery/mapTicketStatus";
import LotteryTicket from "src/models/games/lottery/LotteryTicket";

const TicketInfoDialogBody = (props: any) => {
  const u = useUtils();

  const { currentLanguage, selectedTicket: ticket } = props as {
    currentLanguage: string;
    selectedTicket: LotteryTicket;
  };

  if (!ticket) return <></>;

  return (
    <Grid
      container
      spacing={3}
      sx={dialogBodySx}>
      {ticket.drawNumber >= 0 && (
        <>
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_draw_id_label")}
            value={ticket.drawNumber}
          />
        </>
      )}
      {ticket.ticketNumber && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_ticket_number_label")}
            value={ticket.ticketNumber}
          />
        </>
      )}
      {ticket.amount && ticket.currency && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_amount_label")}
            value={formatMinorUnits(ticket.amount, CurrencySymbolsMap[ticket.currency])}
          />
        </>
      )}
      {ticket.paymentTransactionId && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_payment_trans_id_label")}
            value={ticket.paymentTransactionId}
          />
        </>
      )}
      {ticket.prizeTransactionId && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_prize_trans_id_label")}
            value={ticket.prizeTransactionId}
          />
        </>
      )}
      {ticket.prizePaidAmount > 0 && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_prize_amount_label")}
            value={formatMinorUnits(ticket.prizePaidAmount, CurrencySymbolsMap[ticket.currency])}
          />
        </>
      )}
      {ticket.status && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("lottery:ticket_info_dialog_status_label")}
            value={mapTicketStatus(u, ticket.status)}
          />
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

export default connect(mapStateToProps)(TicketInfoDialogBody);
