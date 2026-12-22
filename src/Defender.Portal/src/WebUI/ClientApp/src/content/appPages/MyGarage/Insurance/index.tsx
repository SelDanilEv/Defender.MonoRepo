import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import {
  Alert,
  Box,
  Button,
  Grid,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";

import { getVehicle, getInsurancePolicies, createInsurancePolicy, updateInsurancePolicy, deleteInsurancePolicy } from "src/api/myGarage";
import type { APICallFailure } from "src/api/APIWrapper/interfaces/APICallProps";
import type { CreateInsurancePolicyRequest } from "src/models/myGarage/CarRequests";
import type { InsurancePolicy, VehicleDetail } from "src/models/myGarage/CarModels";
import SuccessToast from "src/components/Toast/DefaultSuccessToast";

import { actionButtonLayout } from "src/components/Buttons/buttonLayouts";
import PageHeader from "src/components/PageHeader";
import PageState from "src/components/PageState";
import { pagePaddingLayout } from "src/components/layouts/pageLayouts";
import ConfirmDialog from "src/components/ConfirmDialog";
import GarageCard from "../components/GarageCard";
import { recordNameLayout } from "../components/garageStyles";
import { formatDate } from "../helpers/date";
import GarageTable, { type GarageTableRowData } from "../components/GarageTable";
import InsuranceDialog from "../components/InsuranceDialog";
import StatusBadge from "../components/StatusBadge";
import { getGarageFailureMessage } from "../helpers/status";

export default function InsurancePage() {
  const { vehicleId } = useParams();
  const { t, i18n } = useTranslation("myGarage");
  const navigate = useNavigate();
  const [detail, setDetail] = useState<VehicleDetail | null>(null);
  const [policies, setPolicies] = useState<InsurancePolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedPolicy, setSelectedPolicy] = useState<InsurancePolicy | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InsurancePolicy | null>(null);
  const locale = i18n.language === "ru" ? "ru-RU" : "en-US";

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!vehicleId) return;
    setLoading(true);
    setError(null);
    try {
      const [nextDetail, nextPolicies] = await Promise.all([
        getVehicle(vehicleId, null, signal),
        getInsurancePolicies(vehicleId, null, signal),
      ]);
      setDetail(nextDetail);
      setPolicies(nextPolicies);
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

  const sortedPolicies = useMemo(() => [...policies].sort((left, right) => right.endDate.localeCompare(left.endDate)), [policies]);

  const openCreate = () => {
    setSelectedPolicy(null);
    setSubmitError(null);
    setDialogOpen(true);
  };

  const openEdit = (policy: InsurancePolicy) => {
    setSelectedPolicy(policy);
    setSubmitError(null);
    setDialogOpen(true);
  };

  const submit = async (request: CreateInsurancePolicyRequest) => {
    if (!vehicleId) return;
    setMutating(true);
    setSubmitError(null);
    try {
      if (selectedPolicy) {
        await updateInsurancePolicy(vehicleId, selectedPolicy.id, request, null);
        await SuccessToast(t("success.insuranceUpdated"));
      } else {
        await createInsurancePolicy(vehicleId, request, null);
        await SuccessToast(t("success.insuranceCreated"));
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
      await deleteInsurancePolicy(vehicleId, deleteTarget.id, null);
      await SuccessToast(t("success.insuranceDeleted"));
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

  if (loading || error || !detail || !vehicleId) {
    return (
      <PageState
        loading={loading}
        errorMessage={error || t("errors.CAR_VEHICLE_NOT_FOUND")}
        retryLabel={t("retry")}
        onRetry={() => void load()}
      />
    );
  }

  const readOnly = detail.vehicle.archived;

  return (
    <Box sx={pagePaddingLayout}>
      <PageHeader
        title={t("actions.addInsurance")}
        subtitle={`${detail.vehicle.make} ${detail.vehicle.model}`}
        back={{ label: detail.vehicle.displayName, onClick: () => navigate(`/my-garage/vehicles/${vehicleId}`), disabled: mutating }}
        actions={(
          <Button fullWidth variant="contained" startIcon={<AddIcon />} onClick={openCreate} disabled={mutating || readOnly} aria-label={t("actions.addInsurance")} sx={actionButtonLayout}>{t("actions.addInsurance")}</Button>
        )}
      />
      {readOnly ? <Alert severity="info" sx={{ mb: 2 }}>{t("conflicts.vehicleArchived")}</Alert> : null}
      {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
      <GarageCard>
        <GarageTable
          ariaLabel={t("actions.addInsurance")}
          headers={[t("fields.provider"), t("fields.policyNumber"), t("fields.coverageType"), t("fields.startDate"), t("fields.endDate"), t("fields.status"), t("table_actions_column")]}
          rows={sortedPolicies.map((policy): GarageTableRowData => ({
            id: policy.id,
            cells: [
              <>
                <Typography sx={recordNameLayout}>{policy.provider}</Typography>
                {policy.notes ? <Typography variant="caption" color="text.secondary" sx={{ display: "block", overflowWrap: "anywhere" }}>{policy.notes}</Typography> : null}
              </>,
              policy.policyNumber || "-",
              policy.coverageType || "-",
              formatDate(policy.startDate, locale),
              formatDate(policy.endDate, locale),
              <StatusBadge status={policy.status} />,
              <Grid container spacing={1} sx={{ alignItems: "center" }}>
                <Grid size="auto"><Button size="small" onClick={() => openEdit(policy)} disabled={mutating || readOnly} aria-label={`${t("actions.editInsurance")}: ${policy.provider}`}><EditOutlinedIcon fontSize="small" /></Button></Grid>
                <Grid size="auto"><Button size="small" color="error" onClick={() => setDeleteTarget(policy)} disabled={mutating || readOnly} aria-label={`${t("actions.deleteInsurance")}: ${policy.provider}`}><DeleteOutlineIcon fontSize="small" /></Button></Grid>
              </Grid>,
            ],
          }))}
          empty={sortedPolicies.length === 0}
          emptyMessage={t("empty.insurance")}
        />
      </GarageCard>

      <InsuranceDialog open={dialogOpen} policy={selectedPolicy} busy={mutating} submitError={submitError} onClose={() => setDialogOpen(false)} onSubmit={submit} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("actions.deleteInsurance")}
        message={deleteTarget?.provider ?? ""}
        confirmLabel={t("actions.deleteInsurance")}
        cancelLabel={t("actions.cancel")}
        busy={mutating}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </Box>
  );
}
