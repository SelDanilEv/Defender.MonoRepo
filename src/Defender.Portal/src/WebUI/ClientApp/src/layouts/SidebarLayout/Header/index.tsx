import {
  Box,
  alpha,
  IconButton,
  styled,
} from "@mui/material";
import AppTooltip from "src/components/AppTooltip";
import { useContext } from "react";
import MenuTwoToneIcon from "@mui/icons-material/MenuTwoTone";
import CloseTwoToneIcon from "@mui/icons-material/CloseTwoTone";

import HeaderButtons from "./Buttons";
import HeaderUserbox from "./Userbox";

import HeaderPreferences from "src/components/HeaderPreferences";
import { SidebarContext } from "src/contexts/SidebarContext";
import useUtils from "src/appUtils";

const HeaderWrapper = styled(Box)(
  ({ theme }) => `
        height: ${theme.header.height};
        color: ${theme.header.textColor};
        padding: ${theme.spacing(0, 2)};
        right: 0;
        z-index: 6;
        background-color: ${alpha(theme.header.background, 0.95)};
        backdrop-filter: blur(3px);
        position: fixed;
        justify-content: space-between;
        width: 100%;
        @media (min-width: ${theme.breakpoints.values.lg}px) {
            left: ${theme.sidebar.width};
            width: auto;
        }
`
);

function Header() {
  const { sidebarToggle, toggleSidebar } = useContext(SidebarContext);
  const u = useUtils();

  const theme = u.react.theme;

  return (
    <HeaderWrapper
      sx={{
        display: "flex",
        flexDirection: "row-reverse",
        alignItems: "right",
        boxShadow: theme.colors.shadows.header,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center"
        }}>
        <HeaderPreferences />
        <HeaderButtons />
        <HeaderUserbox />
        <Box
          component="span"
          sx={{
            ml: 2,
            display: { lg: "none", xs: "inline-block" },
          }}
        >
          <AppTooltip arrow title="Toggle Menu">
            <IconButton color="primary" onClick={toggleSidebar}>
              {!sidebarToggle ? (
                <MenuTwoToneIcon fontSize="small" />
              ) : (
                <CloseTwoToneIcon fontSize="small" />
              )}
            </IconButton>
          </AppTooltip>
        </Box>
      </Box>
    </HeaderWrapper>
  );
}

export default Header;
