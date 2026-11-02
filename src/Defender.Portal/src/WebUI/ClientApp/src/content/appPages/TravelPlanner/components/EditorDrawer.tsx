import type { ReactNode } from "react";
import { Drawer } from "@mui/material";
import Grid from "@mui/material/Grid";

export interface EditorDrawerProps {
  open: boolean;
  top: { xs: string; md: string };
  children: ReactNode;
}

export const EditorDrawer = ({ open, top, children }: EditorDrawerProps) => (
  <Drawer
    anchor="right"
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
        },
      },
    }}
  >
    <Grid container>
      <Grid size={12}>{open ? children : null}</Grid>
    </Grid>
  </Drawer>
);
