import { type ComponentProps, type ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  Typography,
} from "@mui/material";
import BuildOutlinedIcon from "@mui/icons-material/BuildOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";

import { getVehicle, getHistory } from "src/api/myGarage";
import type { APICallFailure } from "src/api/APIWrapper/interfaces/APICallProps";
import { InsuranceStatus, MaintenanceStatus, type ServiceHistoryPage, type VehicleDetail } from "src/models/myGarage/CarModels";

import { actionButtonLayout } from "src/components/Buttons/buttonLayouts";
import PageHeader from "src/components/PageHeader";
import PageState from "src/components/PageState";
import { pagePaddingLayout } from "src/components/layouts/pageLayouts";
import { formatDate } from "../helpers/date";
import { recordNameLayout } from "../components/garageStyles";
import StatusBadge from "../components/StatusBadge";
import { getGarageFailureMessage } from "../helpers/status";
import { formatMinorCost } from "../helpers/cost";

const sectionActionKeys = {
  maintenance: "actions.addMaintenance",
  history: "actions.recordService",
  insurance: "actions.addInsurance",
} as const;

interface OverviewCardProps {
  title: string;
  actionLabel: string;
  actionIcon: ReactNode;
  onAction: () => void;
  emptyMessage: string;
  rows: ReactNode[];
}

const OverviewCard = ({ title, actionLabel, actionIcon, onAction, emptyMessage, rows }: OverviewCardProps) => (
  <Grid size={{ xs: 12, lg: 4 }}>
    <Card sx={{ height: "100%" }}>
      <CardContent>
        <Grid container wrap="nowrap" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}>
          <Grid sx={{ minWidth: 0 }}><Typography variant="h6">{title}</Typography></Grid>
          <Grid sx={{ minWidth: 0 }}>
            <Button size="small" startIcon={actionIcon} onClick={onAction} sx={{ ...actionButtonLayout, maxWidth: "100%", whiteSpace: "normal" }}>{actionLabel}</Button>
          </Grid>
        </Grid>
        {rows.length === 0 ? <Typography color="text.secondary">{emptyMessage}</Typography> : <Grid container spacing={1}>{rows}</Grid>}
      </CardContent>
    </Card>
  </Grid>
);

const StatusRow = ({ name, status }: { name: string; status: ComponentProps<typeof StatusBadge>["status"] }) => (
  <Grid size={12}>
    <Grid container spacing={1} wrap="nowrap" sx={{ justifyContent: "space-between" }}>
      <Grid sx={{ minWidth: 0 }}><Typography sx={{ overflowWrap: "anywhere" }}>{name}</Typography></Grid>
      <Grid size="auto"><StatusBadge status={status} /></Grid>
    </Grid>
  </Grid>
);

export default function VehicleOverviewPage() {
  const { vehicleId } = useParams();
  const { t, i18n } = useTranslation("myGarage");
  const navigate = useNavigate();
  const [detail, setDetail] = useState<VehicleDetail | null>(null);
  const [history, setHistory] = useState<ServiceHistoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const locale = i18n.language === "ru" ? "ru-RU" : "en-US";

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!vehicleId) return;
    setLoading(true);
    setError(null);
    try {
      const [nextDetail, nextHistory] = await Promise.all([
        getVehicle(vehicleId, null, signal),
        getHistory(vehicleId, 0, 5, null, signal),
      ]);
      setDetail(nextDetail);
      setHistory(nextHistory);
    } catch (failure) {
      if (!signal?.aborted) setError(getGarageFailureMessage(failure as APICallFailure, t));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [t, vehicleId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading || error || !detail) {
    return (
      <PageState
        loading={loading}
        errorMessage={error || t("errors.CAR_VEHICLE_NOT_FOUND")}
        retryLabel={t("retry")}
        onRetry={() => void load()}
      />
    );
  }

  const { vehicle, maintenanceItems, insurancePolicies } = detail;
  const historyItems = history?.items ?? [];
  const counts = maintenanceItems.reduce<Record<MaintenanceStatus, number>>((result, item) => ({ ...result, [item.status]: result[item.status] + 1 }), {
    [MaintenanceStatus.Overdue]: 0,
    [MaintenanceStatus.DueSoon]: 0,
    [MaintenanceStatus.Upcoming]: 0,
    [MaintenanceStatus.NotStarted]: 0,
  });
  const insuranceStatus = insurancePolicies.find((policy) => policy.status === InsuranceStatus.Active)?.status
    ?? insurancePolicies.find((policy) => policy.status === InsuranceStatus.ExpiringSoon)?.status
    ?? insurancePolicies[0]?.status;

  return (
    <Box sx={pagePaddingLayout}>
      <PageHeader
        title={vehicle.displayName}
        subtitle={`${vehicle.make} ${vehicle.model} · ${vehicle.year} · ${vehicle.plate}`}
        back={{ label: t("actions.close"), onClick: () => navigate("/my-garage/vehicles") }}
        actions={vehicle.archived ? <Chip label={t("actions.includeArchived")} /> : undefined}
      />

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("fields.currentOdometerKm")}</Typography><Typography variant="h5">{vehicle.currentOdometerKm == null ? "-" : `${vehicle.currentOdometerKm.toLocaleString(locale)} ${t("units.km")}`}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 6, sm: 3, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("statuses.Overdue")}</Typography><Typography variant="h5">{counts[MaintenanceStatus.Overdue]}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 6, sm: 3, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("statuses.DueSoon")}</Typography><Typography variant="h5">{counts[MaintenanceStatus.DueSoon]}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 6, sm: 3, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("statuses.Upcoming")}</Typography><Typography variant="h5">{counts[MaintenanceStatus.Upcoming]}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 6, sm: 3, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("statuses.NotStarted")}</Typography><Typography variant="h5">{counts[MaintenanceStatus.NotStarted]}</Typography></CardContent></Card></Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 2 }}><Card sx={{ height: "100%" }}><CardContent><Typography color="text.secondary">{t("fields.provider")}</Typography>{insuranceStatus ? <StatusBadge status={insuranceStatus} /> : <Typography>{t("empty.insurance")}</Typography>}</CardContent></Card></Grid>
      </Grid>

      <Grid container spacing={2}>
        <OverviewCard
          title={t("fields.name")}
          actionLabel={t("actions.addMaintenance")}
          actionIcon={<BuildOutlinedIcon />}
          onAction={() => navigate(`/my-garage/vehicles/${vehicle.id}/maintenance`)}
          emptyMessage={t("empty.maintenance")}
          rows={maintenanceItems.slice(0, 5).map((item) => <StatusRow key={item.id} name={item.name} status={item.status} />)}
        />
        <OverviewCard
          title={t("fields.vehicleHistory")}
          actionLabel={t("actions.recordService")}
          actionIcon={<HistoryOutlinedIcon />}
          onAction={() => navigate(`/my-garage/vehicles/${vehicle.id}/history`)}
          emptyMessage={t("empty.overviewHistory")}
          rows={historyItems.slice(0, 5).map((record) => (
            <Grid key={record.id} size={12}>
              <Typography sx={recordNameLayout}>{record.title}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{formatDate(record.date, locale)} · {record.odometerKm.toLocaleString(locale)} {t("units.km")}{record.costAmountMinor != null && record.costCurrency != null ? ` · ${formatMinorCost(record.costAmountMinor, record.costCurrency)}` : ""}</Typography>
            </Grid>
          ))}
        />
        <OverviewCard
          title={t("fields.provider")}
          actionLabel={t("actions.addInsurance")}
          actionIcon={<ShieldOutlinedIcon />}
          onAction={() => navigate(`/my-garage/vehicles/${vehicle.id}/insurance`)}
          emptyMessage={t("empty.insurance")}
          rows={insurancePolicies.slice(0, 5).map((policy) => <StatusRow key={policy.id} name={policy.provider} status={policy.status} />)}
        />
      </Grid>

      <Grid container spacing={1} sx={{ mt: 3 }}>
        {(["maintenance", "history", "insurance"] as const).map((section) => (
          <Grid key={section} size={{ xs: 12, sm: "auto" }}>
            <Button fullWidth variant="outlined" onClick={() => navigate(`/my-garage/vehicles/${vehicle.id}/${section}`)} sx={actionButtonLayout}>{t(sectionActionKeys[section])}</Button>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
