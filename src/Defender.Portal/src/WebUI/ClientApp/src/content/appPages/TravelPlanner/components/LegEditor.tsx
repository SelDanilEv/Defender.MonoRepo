import { useEffect, useState } from "react";
import { Button, MenuItem, TextField, ToggleButton, Tooltip, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import {
  ItineraryLeg,
  ItineraryLegInput,
  ItineraryStop,
  ItineraryWarning,
  LEG_STATUSES,
  LegStatus,
  TRANSPORT_MODES,
  TransportMode,
  toLegInput,
} from "src/api/travelItinerary";
import { TransportModeIcon } from "../TransportModeIcon";
import { WarningList, warningsFor } from "./WarningList";
import { ZonedDateTimeField } from "./ZonedDateTimeField";

export interface LegEditorProps {
  leg: ItineraryLeg;
  fromStop: ItineraryStop;
  toStop: ItineraryStop;
  warnings: ItineraryWarning[];
  busy?: boolean;
  onSave: (leg: ItineraryLegInput) => void;
  onRemove: () => void;
  onComputeRoute: () => void;
  onClose: () => void;
}

const emptyToNull = (value: string | null | undefined) => (value && value.trim() !== "" ? value.trim() : null);

export const LegEditor = ({ leg, fromStop, toStop, warnings, busy, onSave, onRemove, onComputeRoute, onClose }: LegEditorProps) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ItineraryLeg>(leg);

  useEffect(() => {
    setDraft(leg);
  }, [leg]);

  const patch = (changes: Partial<ItineraryLeg>) => setDraft((current) => ({ ...current, ...changes }));
  const costText = draft.costAmount === null || draft.costAmount === undefined ? "" : String(draft.costAmount);

  return (
    <Grid container spacing={1.5} component="form" aria-label={t("travelPlanner:legs.edit")}
      onSubmit={(event) => {
        event.preventDefault();
        const hasCost = draft.costAmount !== null && draft.costAmount !== undefined;
        onSave(toLegInput({
          ...draft,
          carrier: emptyToNull(draft.carrier),
          number: emptyToNull(draft.number),
          bookingRef: emptyToNull(draft.bookingRef),
          bookingUrl: emptyToNull(draft.bookingUrl),
          notes: emptyToNull(draft.notes),
          currencyCode: hasCost ? emptyToNull(draft.currencyCode)?.toUpperCase() ?? null : null,
        }));
      }}>
      <Grid size={12}>
        <Typography variant="subtitle2">{fromStop.name} → {toStop.name}</Typography>
      </Grid>
      <Grid size={12}>
        <WarningList warnings={warningsFor(warnings, { legId: leg.id })} />
      </Grid>
      <Grid size={12} container spacing={0.5} role="group" aria-label={t("travelPlanner:fields.mode")}>
        {TRANSPORT_MODES.map((mode) => (
          <Grid key={mode}>
            <Tooltip title={t(`travelPlanner:modes.${mode}`)}>
              <ToggleButton size="small" value={mode} selected={draft.mode === mode} aria-label={t(`travelPlanner:modes.${mode}`)} aria-pressed={draft.mode === mode} onChange={() => patch({ mode })}>
                <TransportModeIcon mode={mode} fontSize="small" />
              </ToggleButton>
            </Tooltip>
          </Grid>
        ))}
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.departAt")} value={draft.departAt} timeZoneId={fromStop.timeZoneId} onChange={(iso) => patch({ departAt: iso })} />
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.arriveAt")} value={draft.arriveAt} timeZoneId={toStop.timeZoneId} onChange={(iso) => patch({ arriveAt: iso })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" label={t("travelPlanner:fields.carrier")} value={draft.carrier ?? ""} onChange={(event) => patch({ carrier: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" label={t("travelPlanner:fields.number")} value={draft.number ?? ""} onChange={(event) => patch({ number: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" label={t("travelPlanner:fields.bookingRef")} value={draft.bookingRef ?? ""} onChange={(event) => patch({ bookingRef: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" type="url" label={t("travelPlanner:fields.bookingUrl")} value={draft.bookingUrl ?? ""} onChange={(event) => patch({ bookingUrl: event.target.value })} />
      </Grid>
      <Grid size={4}>
        <TextField fullWidth size="small" type="number" label={t("travelPlanner:fields.cost")} value={costText} slotProps={{ htmlInput: { min: 0, step: "any" } }}
          onChange={(event) => patch({ costAmount: event.target.value === "" ? null : Number(event.target.value) })} />
      </Grid>
      <Grid size={4}>
        <TextField fullWidth size="small" label={t("travelPlanner:fields.currency")} value={draft.currencyCode ?? ""} slotProps={{ htmlInput: { maxLength: 3 } }}
          onChange={(event) => patch({ currencyCode: event.target.value.toUpperCase() })} />
      </Grid>
      <Grid size={4}>
        <TextField select fullWidth size="small" label={t("travelPlanner:fields.status")} value={draft.status} onChange={(event) => patch({ status: event.target.value as LegStatus })}>
          {LEG_STATUSES.map((status) => <MenuItem key={status} value={status}>{t(`travelPlanner:legStatuses.${status}`)}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid size={12}>
        <TextField fullWidth multiline minRows={2} size="small" label={t("travelPlanner:fields.notes")} value={draft.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
      </Grid>
      <Grid size={12}>
        <Typography variant="caption" color="text.secondary">
          {t("travelPlanner:legs.routeInfo", {
            source: leg.routeSource,
            distance: leg.distanceMeters ? Math.round(leg.distanceMeters / 1000) : "-",
            minutes: leg.durationSeconds ? Math.round(leg.durationSeconds / 60) : "-",
          })}
        </Typography>
      </Grid>
      <Grid size={12} container spacing={1} sx={{ justifyContent: "space-between" }}>
        <Grid container spacing={1}>
          <Grid><Button color="error" disabled={busy} onClick={onRemove}>{t("travelPlanner:actions.delete")}</Button></Grid>
          <Grid><Button disabled={busy} onClick={onComputeRoute}>{t("travelPlanner:legs.computeRoute")}</Button></Grid>
        </Grid>
        <Grid container spacing={1}>
          <Grid><Button onClick={onClose}>{t("travelPlanner:actions.close")}</Button></Grid>
          <Grid><Button type="submit" variant="contained" disabled={busy}>{t("travelPlanner:actions.save")}</Button></Grid>
        </Grid>
      </Grid>
    </Grid>
  );
};
