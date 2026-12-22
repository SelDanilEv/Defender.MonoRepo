import { FC, ReactNode, useEffect, useRef } from "react";
import { Box } from "@mui/material";
import { connect } from "react-redux";
import { Navigate, Outlet } from "react-router";

import Sidebar from "./Sidebar";
import Header from "./Header";
import { logoutPortal } from "../sharedActions";

import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import { logout } from "src/actions/sessionActions";
import apiUrls from "src/api/apiUrls";
import useUtils from "src/appUtils";
import { getProtectedRedirectPath } from "src/layouts/authGuard";
import TelegramShell from "src/telegram/TelegramShell";
import { isTelegramMiniApp } from "src/telegram/telegramWebApp";

interface SidebarLayoutProps {
  children?: ReactNode;
}

const SidebarLayout: FC<SidebarLayoutProps> = (props: any) => {
  const u = useUtils();
  const utilsRef = useRef(u);
  utilsRef.current = u;
  const logoutRef = useRef(props.logout);
  logoutRef.current = props.logout;
  const theme = u.react.theme;
  const redirectPath = getProtectedRedirectPath(props.session);

  useEffect(() => {
    if (redirectPath) {
      return;
    }

    APICallWrapper({
      url: apiUrls.home.authcheck,
      options: {
        method: "GET",
      },
      utils: utilsRef.current,
      onFailure: async (response) => {
        if (response.status === 401) {
          logoutPortal(utilsRef.current, logoutRef.current);
        }
      },
    });
  }, [redirectPath]);

  if (redirectPath) {
    return <Navigate to={redirectPath} replace />;
  }

  if (isTelegramMiniApp()) {
    return (
      <TelegramShell>
        <Box sx={{ fontSize: u.isMobile ? "0.9em" : "0.98em" }}>
          <Outlet />
        </Box>
      </TelegramShell>
    );
  }

  return (
    <>
      <Box
        sx={{
          flex: 1,
          height: "100%",

          ".MuiPageTitle-wrapper": {
            background:
              theme.palette.mode === "dark"
                ? theme.colors.alpha.trueWhite[5]
                : theme.colors.alpha.white[50],
            marginBottom: `${theme.spacing(4)}`,
            boxShadow: theme.colors.shadows.pageTitle,
          },
        }}
      >
        <Header />
        <Sidebar />
        <Box
          sx={{
            position: "relative",
            zIndex: 5,
            display: "block",
            flex: 1,
            pt: `${theme.header.height}`,
            [theme.breakpoints.up("lg")]: {
              ml: `${theme.sidebar.width}`,
            },
          }}
        >
          <Box
            sx={{
              display: "block",
              p: 1,
              fontSize: u.isMobile ? "0.9em" : "0.98em"
            }}>
            <Outlet />
          </Box>
        </Box>
      </Box>
    </>
  );
};

const mapStateToProps = (state: any) => {
  return {
    session: state.session,
  };
};

const mapDispatchToProps = (dispatch: any) => {
  return {
    logout: () => {
      dispatch(logout());
    },
  };
};

export default connect(mapStateToProps, mapDispatchToProps)(SidebarLayout);
