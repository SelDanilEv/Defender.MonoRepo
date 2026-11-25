import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  FormControl,
  Grid,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  TablePagination,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import { getVehicle, getHistory, createHistory, updateHistory, deleteHistory } from "src/api/myGarage";
import type { APICallFailure } from "src/api/APIWrapper/interfaces/APICallProps";
import type { CreateServiceHistoryRequest } from "src/models/myGarage/CarRequests";
import { HistoryType, type ServiceHistoryPage, type ServiceHistoryRecord, type VehicleDetail } from "src/models/myGarage/CarModels";
import SuccessToast from "src/components/Toast/DefaultSuccessToast";

import ConfirmDialog from "src/components/ConfirmDialog";
import GarageTable, { type GarageTableRowData } from "../components/GarageTable";
import HistoryDialog from "../components/HistoryDialog";
import { getLinkedMaintenanceLabels } from "../helpers/historySelection";
import { formatMinorCost } from "../helpers/money";
import { getGarageFailureMessage } from "../helpers/status";

const formatDate = (value: string, locale: string) => new Intl.DateTimeFormat(locale).format(new Date(`${value}T00:00:00`));

export default function HistoryPage() {
  const { vehicleId } = useParams();
  const { t, i18n } = useTranslation("myGarage");
  const navigate = useNavigate();
  const [detail, setDetail] = useState<VehicleDetail | null>(null);
  const [history, setHistory] = useState<ServiceHistoryPage | null>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [typeFilter, setTypeFilter] = useState<HistoryType | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<ServiceHistoryRecord | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceHistoryRecord | null>(null);
  const locale = i18n.language === "ru" ? "ru-RU" : "en-US";

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!vehicleId) return;
    setLoading(true);
    setError(null);
    try {
      const [nextDetail, nextHistory] = await Promise.all([
        getVehicle(vehicleId, null, signal),
        getHistory(vehicleId, page, pageSize, null, signal),
      ]);
      setDetail(nextDetail);
      setHistory(nextHistory);
    } catch (failure) {
      if (!signal?.aborted) setError(getGarageFailureMessage(failure as APICallFailure, t));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, pageSize, t, vehicleId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const filteredItems = useMemo(() => (history?.items ?? []).filter((record) => {
    if (typeFilter && record.type !== typeFilter) return false;
    if (fromDate && record.date < fromDate) return false;
    if (toDate && record.date > toDate) return false;
    return true;
  }), [fromDate, history?.items, toDate, typeFilter]);

  const openCreate = () => {
    setSelectedRecord(null);
    setSubmitError(null);
    setDialogOpen(true);
  };

  const openEdit = (record: ServiceHistoryRecord) => {
    setSelectedRecord(record);
    setSubmitError(null);
    setDialogOpen(true);
  };

  const submit = async (request: CreateServiceHistoryRequest) => {
    if (!vehicleId) return;
    setMutating(true);
    setSubmitError(null);
    try {
      if (selectedRecord) {
        await updateHistory(vehicleId, selectedRecord.id, request, null);
        await SuccessToast(t("success.historyUpdated"));
      } else {
        await createHistory(vehicleId, request, null);
        await SuccessToast(t("success.historyCreated"));
      }
      setDialogOpen(false);
      await load();
    } catch (failure) {
      const typed = failure as APICallFailure;
      setSubmitError(getGarageFailureMessage(typed, t));
      if (typed.status === 409) await load();
    } finally {
      setMutating(false);
    }
  };

  const remove = async () => {
    if (!vehicleId || !deleteTarget) return;
    setMutating(true);
    try {
      await deleteHistory(vehicleId, deleteTarget.id, null);
      await SuccessToast(t("success.historyDeleted"));
      setDeleteTarget(null);
      await load();
    } catch (failure) {
      const typed = failure as APICallFailure;
      setError(getGarageFailureMessage(typed, t));
      setDeleteTarget(null);
      if (typed.status === 409) await load();
    } finally {
      setMutating(false);
    }
  };

  if (loading) return <Box sx={{ p: { xs: 2, sm: 3, lg: 4 } }}><LinearProgress /></Box>;
  if (error || !detail || !history || !vehicleId) return <Box sx={{ p: { xs: 2, sm: 3, lg: 4 } }}><Alert severity="error" action={<Button color="inherit" onClick={() => void load()}>{t("retry")}</Button>}>{error || t("errors.CAR_VEHICLE_NOT_FOUND")}</Alert></Box>;

  const readOnly = detail.vehicle.archived;

  return (
    <Box sx={{ p: { xs: 2, sm: 3, lg: 4 } }}>
      <Grid container spacing={2} sx={{ alignItems: "center", mb: 2 }}>
        <Grid size={{ xs: 12, sm: "auto" }} sx={{ minWidth: 0 }}><Button startIcon={<ArrowBackIcon />} onClick={() => navigate(`/my-garage/vehicles/${vehicleId}`)} disabled={mutating} sx={{ minHeight: 44, maxWidth: "100%", whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "left" }}>{detail.vehicle.displayName}</Button></Grid>
        <Grid size={{ xs: 12, sm: "grow" }} sx={{ minWidth: 0 }}><Typography component="h1" variant="h4">{t("fields.vehicleHistory")}</Typography><Typography color="text.secondary">{detail.vehicle.make} {detail.vehicle.model}</Typography></Grid>
        <Grid size={{ xs: 12, sm: "auto" }}><Button variant="contained" startIcon={<AddIcon />} onClick={openCreate} disabled={mutating || readOnly} aria-label={t("actions.recordService")} sx={{ minHeight: 44 }}>{t("actions.recordService")}</Button></Grid>
      </Grid>
      {readOnly ? <Alert severity="info" sx={{ mb: 2 }}>{t("conflicts.vehicleArchived")}</Alert> : null}
      {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, sm: 4 }}><FormControl fullWidth disabled={mutating}><InputLabel id="history-filter-type-label">{t("fields.type")}</InputLabel><Select id="history-filter-type" labelId="history-filter-type-label" label={t("fields.type")} value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as HistoryType | "")}><MenuItem value="">-</MenuItem>{Object.values(HistoryType).map((type) => <MenuItem key={type} value={type}>{t(`types.${type}`)}</MenuItem>)}</Select></FormControl></Grid>
        <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth type="date" label={t("fields.startDate")} value={fromDate} onChange={(event) => setFromDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} disabled={mutating} /></Grid>
        <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth type="date" label={t("fields.endDate")} value={toDate} onChange={(event) => setToDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} disabled={mutating} /></Grid>
      </Grid>

      <Card><CardContent sx={{ p: 0, "&:last-child": { pb: 0 } }}>
        <GarageTable
          ariaLabel={t("fields.vehicleHistory")}
          headers={[t("fields.date"), t("fields.type"), t("fields.title"), t("fields.odometerKm"), t("fields.cost"), t("fields.linkedMaintenance"), t("table_actions_column")]}
          rows={filteredItems.map((record): GarageTableRowData => ({
            id: record.id,
            cells: [
              formatDate(record.date, locale),
              t(`types.${record.type}`),
              <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{record.title}</Typography>,
              `${record.odometerKm.toLocaleString(locale)} ${t("units.km")}`,
              formatMinorCost(record.costAmountMinor, record.costCurrency),
              getLinkedMaintenanceLabels(record.linkedMaintenanceItemIds, detail.maintenanceItems).join(", ") || "-",
              <Grid container spacing={1} sx={{ alignItems: "center" }}>
                <Grid size="auto"><Button size="small" onClick={() => openEdit(record)} disabled={mutating || readOnly} aria-label={`${t("actions.editHistory")}: ${record.title}`}><EditOutlinedIcon fontSize="small" /></Button></Grid>
                <Grid size="auto"><Button size="small" color="error" onClick={() => setDeleteTarget(record)} disabled={mutating || readOnly} aria-label={`${t("actions.deleteHistory")}: ${record.title}`}><DeleteOutlineIcon fontSize="small" /></Button></Grid>
              </Grid>,
            ],
          }))}
          empty={filteredItems.length === 0}
          emptyMessage={t("empty.history")}
        />
        <TablePagination component="div" count={history.totalItemsCount} page={history.currentPage} rowsPerPage={Math.min(history.pageSize, 100)} rowsPerPageOptions={[25, 50, 100]} onPageChange={(_, nextPage) => setPage(nextPage)} onRowsPerPageChange={(event) => { setPage(0); setPageSize(Math.min(Number(event.target.value), 100)); }} labelRowsPerPage={t("table_rows_per_page_label")} disabled={mutating} slotProps={{ select: { inputProps: { "aria-label": t("table_rows_per_page_label") } } }} />
      </CardContent></Card>

      <HistoryDialog open={dialogOpen} record={selectedRecord} maintenanceItems={detail.maintenanceItems} busy={mutating} submitError={submitError} onClose={() => setDialogOpen(false)} onSubmit={submit} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("actions.deleteHistory")}
        message={deleteTarget?.title ?? ""}
        confirmLabel={t("actions.deleteHistory")}
        cancelLabel={t("actions.cancel")}
        busy={mutating}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </Box>
  );
}
