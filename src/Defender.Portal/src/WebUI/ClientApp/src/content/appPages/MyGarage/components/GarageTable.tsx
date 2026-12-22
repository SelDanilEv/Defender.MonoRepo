import {
  Box,
  Card,
  CardContent,
  CircularProgress,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import type { Key, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { actionButtonLayout } from "src/components/Buttons/buttonLayouts";
import { recordNameLayout } from "./garageStyles";

export interface GarageTableRowData {
  id: Key;
  cells: ReactNode[];
}

interface GarageTableProps {
  ariaLabel: string;
  headers: ReactNode[];
  rows: GarageTableRowData[];
  empty?: boolean;
  emptyMessage?: string;
  loading?: boolean;
}

export default function GarageTable({
  ariaLabel,
  headers,
  rows,
  empty = false,
  emptyMessage,
  loading = false,
}: GarageTableProps) {
  const { t } = useTranslation("myGarage");
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("lg"));

  if (mobile) {
    return (
      <Grid container component="ul" role="list" aria-label={ariaLabel} spacing={1.5} sx={{ m: 0, p: 2, listStyle: "none" }}>
        {loading || empty ? (
          <Grid component="li" size={12}>
            <Card variant="outlined">
              <CardContent>
                {loading ? (
                  <Grid container sx={{ justifyContent: "center", py: 2 }}>
                    <CircularProgress size={24} aria-label={t("loading")} />
                  </Grid>
                ) : (
                  <Typography color="text.secondary" sx={{ py: 2, textAlign: "center" }}>{emptyMessage}</Typography>
                )}
              </CardContent>
            </Card>
          </Grid>
        ) : rows.map((row) => (
          <Grid key={row.id} component="li" size={12} sx={{ minWidth: 0 }}>
            <Card variant="outlined">
              <CardContent sx={{ p: 2, "&:last-child": { pb: 2 } }}>
                <Grid container component="dl" spacing={1.5} sx={{ m: 0 }}>
                  {headers.map((header, index) => (
                    <Grid
                      key={`${String(row.id)}-${index}`}
                      component="div"
                      size={{ xs: 12, sm: index === headers.length - 1 ? 12 : 6 }}
                      sx={{ minWidth: 0 }}
                    >
                      <Typography component="dt" variant="caption" color="text.secondary" sx={recordNameLayout}>
                        {header}
                      </Typography>
                      <Box
                        component="dd"
                        sx={{
                          m: 0,
                          minWidth: 0,
                          overflowWrap: "anywhere",
                          "& .MuiTypography-root": { overflowWrap: "anywhere" },
                          "& .MuiButton-root": { ...actionButtonLayout, minWidth: 44, whiteSpace: "normal" },
                          "& .MuiChip-root": { maxWidth: "100%" },
                          "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere" },
                        }}
                      >
                        {row.cells[index]}
                      </Box>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    );
  }

  return (
    <TableContainer sx={{ overflowX: "auto" }}>
      <Table aria-label={ariaLabel} size="small" sx={{ minWidth: 760, "& th, & td": { overflowWrap: "break-word" }, "& .MuiButton-root": { ...actionButtonLayout, minWidth: 44 } }}>
        <TableHead>
          <TableRow>
            {headers.map((header, index) => <TableCell key={index}>{header}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={headers.length}>
                <Grid container sx={{ justifyContent: "center", py: 3 }}>
                  <CircularProgress size={24} aria-label={t("loading")} />
                </Grid>
              </TableCell>
            </TableRow>
          ) : empty ? (
            <TableRow>
              <TableCell colSpan={headers.length}>
                <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
                  {emptyMessage}
                </Typography>
              </TableCell>
            </TableRow>
          ) : rows.map((row) => (
            <TableRow hover key={row.id}>
              {row.cells.map((cell, index) => <TableCell key={`${String(row.id)}-${index}`}>{cell}</TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
