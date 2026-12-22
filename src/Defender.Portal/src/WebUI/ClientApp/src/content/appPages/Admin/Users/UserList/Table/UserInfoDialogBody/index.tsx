import { Grid } from "@mui/material";
import { format } from "date-fns";
import { connect } from "react-redux";

import useUtils from "src/appUtils";
import DetailRow from "src/components/DetailRow";
import SectionDivider from "src/components/SectionDivider";
import { dialogBodySx } from "src/components/Dialog/layout";
import DateLocales from "src/consts/DateLocales";
import { UserOnlyInfo } from "src/models/UserOnlyInfo";

const UserInfoDialogBody = (props: any) => {
  const u = useUtils();

  const { currentLanguage, user: user } = props as {
    currentLanguage: string;
    user: UserOnlyInfo;
  };

  if (!user) return <></>;

  return (
    <Grid
      container
      spacing={3}
      sx={dialogBodySx}>
      {user.id && (
        <>
          <Grid
            size={{
              xs: 12,
              sm: 12
            }}>
            {user.id}
          </Grid>
        </>
      )}
      {user.email && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("admin_users_page__user_info_dialog_email_label")}
            value={user.email}
          />
        </>
      )}
      {user.nickname && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("admin_users_page__user_info_dialog_nickname_label")}
            value={user.nickname}
          />
        </>
      )}
      {user.phoneNumber && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("admin_users_page__user_info_dialog_phone_number_label")}
            value={user.phoneNumber}
          />
        </>
      )}
      {user.createdDate && (
        <>
          <SectionDivider />
          <DetailRow
            label={u.t("admin_users_page__user_info_dialog_created_date_label")}
            value={format(new Date(user.createdDate), "dd MMMM yyyy  hh:mm", { locale: DateLocales[currentLanguage], })}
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

export default connect(mapStateToProps)(UserInfoDialogBody);
