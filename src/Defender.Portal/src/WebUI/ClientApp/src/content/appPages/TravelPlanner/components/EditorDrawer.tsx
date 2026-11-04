import type { ReactNode } from "react";
import { Drawer, useMediaQuery, useTheme } from "@mui/material";
import Grid from "@mui/material/Grid";
import { touchTargetLayout } from "src/components/Buttons/buttonLayouts";

export interface EditorDrawerProps {
  open: boolean;
  top: { xs: string; md: string };
  children: ReactNode;
}

export const EditorDrawer = ({ open, top, children }: EditorDrawerProps) => {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"), { noSsr: true });
  const anchor = isDesktop ? "right" : "bottom";

  return (
    <Drawer
      anchor={anchor}
      variant="persistent"
      open={open}
      data-testid="editor-drawer"
      slotProps={{
        paper: {
          sx: {
            top,
            height: { xs: `calc(100% - ${top.xs})`, md: `calc(100% - ${top.md})` },
            width: { xs: "100%", sm: 440 },
            maxWidth: "100%",
            p: 2,
            overflowY: "auto",
            boxSizing: "border-box",
            ...touchTargetLayout(theme),
          },
        },
      }}
    >
      <Grid container>
        <Grid size={12}>{open ? children : null}</Grid>
      </Grid>
    </Drawer>
  );
};
