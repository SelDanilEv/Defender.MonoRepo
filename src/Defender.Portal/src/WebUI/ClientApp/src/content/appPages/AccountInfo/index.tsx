import {
  Box,
  Typography,
  IconButton,
  Grid,
  Divider,
  Card,
} from "@mui/material";
import AppTooltip from "src/components/AppTooltip";
import ArrowBackTwoToneIcon from "@mui/icons-material/ArrowBackTwoTone";
import { connect } from "react-redux";
import { Helmet } from "react-helmet-async";

import EditUserInfo from "./EditUserInfo";

import useUtils from "src/appUtils";
import EditSensitiveUserInfo from "./EditSensitiveUserInfo";

export const AccountInfoPage = ({ currentUser }: { currentUser?: { nickname?: string | null } }) => {
  const u = useUtils();

  const GetUserNicknameForHeader = () => {
    const nickname = currentUser?.nickname?.trim();

    if (!nickname) return "Profile";

    const maxLength = 12;
    const smallWindowWidth = 600;

    if (
      nickname.length < maxLength ||
      window.innerWidth > smallWindowWidth
    ) {
      return nickname;
    }

    return nickname.substring(0, maxLength) + "...";
  };

  return (
    <>
      <Helmet>
        <title>Account</title>
      </Helmet>
      <Box
        sx={{
          display: "flex",
          mb: 3
        }}>
        <AppTooltip arrow placement="top" title="Go back">
          <IconButton
            onClick={() => u.react.navigate("/home")}
            color="primary"
            sx={{ mr: 2 }}
          >
            <ArrowBackTwoToneIcon />
          </IconButton>
        </AppTooltip>
        <Grid container sx={{
          alignContent: "center"
        }}>
          <Typography variant="h3" component="h3">
            {u.t("personal_info_page__title")}{" "}
            <i>{GetUserNicknameForHeader()}</i>
          </Typography>
        </Grid>
      </Box>
      <Card sx={{ mb: "15px" }}>
        <Box
          sx={{
            p: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}>
          <Box>
            <Typography variant="h3">
              {u.t("personal_info_page__account_info")}
            </Typography>
          </Box>
        </Box>
        <Divider />
        {<EditUserInfo />}
      </Card>
      <Card>
        <Box
          sx={{
            p: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}>
          <Box>
            <Typography variant="h3">
              {u.t("personal_info_page__sensitive_account_info")}
            </Typography>
          </Box>
        </Box>
        <Divider />
        {<EditSensitiveUserInfo />}
      </Card>
    </>
  );
};

const mapStateToProps = (state: any) => {
  return {
    currentUser: state.session.user,
  };
};

export default connect(mapStateToProps)(AccountInfoPage);
