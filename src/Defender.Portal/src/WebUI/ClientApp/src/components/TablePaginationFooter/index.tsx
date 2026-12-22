import { type ReactNode, useId } from "react";
import { Grid, TablePagination, type TablePaginationProps, Typography } from "@mui/material";

import useUtils from "src/appUtils";

export interface TablePaginationFooterProps {
  count: number;
  page: number;
  rowsPerPage: number;
  rowsPerPageOptions: number[];
  onPageChange: TablePaginationProps["onPageChange"];
  onRowsPerPageChange: NonNullable<TablePaginationProps["onRowsPerPageChange"]>;
  summary?: ReactNode;
  disabled?: boolean;
}

const TablePaginationFooter = ({ summary, ...paginationProps }: TablePaginationFooterProps) => {
  const u = useUtils();
  const labelId = useId();
  const rowsPerPageLabel = u.t("table_rows_per_page_label");

  return (
    <Grid container spacing={0.5} sx={{ alignItems: "center", justifyContent: "flex-end", px: 1.5, pt: 0.5, pb: 0.75 }}>
      {summary && <Grid size="grow">{summary}</Grid>}
      <Grid>
        <Typography
          id={labelId}
          variant="body2"
          sx={{ textAlign: "center", fontSize: u.isMobile ? "0.68rem" : "0.8rem", lineHeight: 1.2 }}
        >
          {rowsPerPageLabel}
        </Typography>
      </Grid>
      <Grid>
        <TablePagination
          {...paginationProps}
          component="div"
          labelRowsPerPage=""
          slotProps={{ select: { labelId, inputProps: { "aria-label": rowsPerPageLabel } } }}
          getItemAriaLabel={(type) => `${type} page`}
        />
      </Grid>
    </Grid>
  );
};

export default TablePaginationFooter;
