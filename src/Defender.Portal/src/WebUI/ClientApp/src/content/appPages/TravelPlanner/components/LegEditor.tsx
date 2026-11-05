import { useEffect, useState } from "react";
import { Button, MenuItem, TextField, ToggleButton, Typography } from "@mui/material";
import AppTooltip from "src/components/AppTooltip";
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
import { WarningIndicator, warningsFor } from "./WarningIndicator";
import { ZonedDateTimeField } from "./ZonedDateTimeField";

interface LegEditorCommonProps {
  fromStop: ItineraryStop;
  toStop: ItineraryStop;
  busy?: boolean;
  readOnly?: boolean;
  onSave: (leg: ItineraryLegInput) => void;
  onClose: () => void;
}

export type LegEditorProps = LegEditorCommonProps & (
  | { mode: "edit"; leg: ItineraryLeg; warnings: ItineraryWarning[]; onRemove: () => void; onComputeRoute: () => void }
  | { mode: "create"; draft: ItineraryLegInput; stops: ItineraryStop[]; onDraftChange: (draft: ItineraryLegInput) => void }
);

const emptyToNull = (value: string | null | undefined) => (value && value.trim() !== "" ? value.trim() : null);

export const LegEditor = (props: LegEditorProps) => {
  const { t } = useTranslation();
  const editLeg = props.mode === "edit" ? props.leg : null;
  const [draft, setDraft] = useState<ItineraryLegInput>(() => props.mode === "create" ? props.draft : toLegInput(props.leg));
  const fieldsDisabled = Boolean(props.busy || props.readOnly);

  useEffect(() => {
    if (editLeg) setDraft(toLegInput(editLeg));
  }, [editLeg]);

  const patch = (changes: Partial<ItineraryLegInput>) => {
    if (fieldsDisabled) return;
    const nextDraft = { ...draft, ...changes };
    setDraft(nextDraft);
    if (props.mode === "create") props.onDraftChange(nextDraft);
  };
  const costText = draft.costAmount === null || draft.costAmount === undefined ? "" : String(draft.costAmount);
  const stops = props.mode === "create" ? props.stops : [props.fromStop, props.toStop];
  const fromStop = stops.find((stop) => stop.id === draft.fromStopId) ?? props.fromStop;
  const toStop = stops.find((stop) => stop.id === draft.toStopId) ?? props.toStop;

  return (
    <Grid container spacing={1.5} component="form" aria-label={t(props.mode === "create" ? "travelPlanner:legs.create" : "travelPlanner:legs.edit")}
      onSubmit={(event) => {
        event.preventDefault();
        if (fieldsDisabled) return;
        const hasCost = draft.costAmount !== null && draft.costAmount !== undefined;
        props.onSave({
          ...draft,
          carrier: emptyToNull(draft.carrier),
          number: emptyToNull(draft.number),
          bookingRef: emptyToNull(draft.bookingRef),
          bookingUrl: emptyToNull(draft.bookingUrl),
          notes: emptyToNull(draft.notes),
          currencyCode: hasCost ? emptyToNull(draft.currencyCode)?.toUpperCase() ?? null : null,
        });
      }}>
      {props.mode === "create" && (
        <>
          <Grid size={6}>
            <TextField select fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.fromStop")} value={draft.fromStopId} onChange={(event) => patch({ fromStopId: event.target.value })}>
              {props.stops.map((stop) => <MenuItem key={stop.id} value={stop.id}>{stop.name}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={6}>
            <TextField select fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.toStop")} value={draft.toStopId} onChange={(event) => patch({ toStopId: event.target.value })}>
              {props.stops.map((stop) => <MenuItem key={stop.id} value={stop.id}>{stop.name}</MenuItem>)}
            </TextField>
          </Grid>
        </>
      )}
      <Grid size={12} container spacing={0.5} sx={{ alignItems: "center" }}>
        <Grid><Typography variant="subtitle2">{fromStop.name} → {toStop.name}</Typography></Grid>
        {props.mode === "edit" && <Grid><WarningIndicator warnings={warningsFor(props.warnings, { legId: props.leg.id })} /></Grid>}
      </Grid>
      <Grid size={12} container spacing={0.5} role="group" aria-label={t("travelPlanner:fields.mode")}>
        {TRANSPORT_MODES.map((mode) => (
          <Grid key={mode}>
            <AppTooltip title={t(`travelPlanner:modes.${mode}`)}>
              <ToggleButton size="small" disabled={fieldsDisabled} value={mode} selected={draft.mode === mode} aria-label={t(`travelPlanner:modes.${mode}`)} aria-pressed={draft.mode === mode} onChange={() => patch({ mode })}>
                <TransportModeIcon mode={mode} fontSize="small" />
              </ToggleButton>
            </AppTooltip>
          </Grid>
        ))}
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.departAt")} value={draft.departAt} timeZoneId={fromStop.timeZoneId} disabled={fieldsDisabled} onChange={(iso) => patch({ departAt: iso })} />
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.arriveAt")} value={draft.arriveAt} timeZoneId={toStop.timeZoneId} disabled={fieldsDisabled} onChange={(iso) => patch({ arriveAt: iso })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.carrier")} value={draft.carrier ?? ""} onChange={(event) => patch({ carrier: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.number")} value={draft.number ?? ""} onChange={(event) => patch({ number: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.bookingRef")} value={draft.bookingRef ?? ""} onChange={(event) => patch({ bookingRef: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} type="url" label={t("travelPlanner:fields.bookingUrl")} value={draft.bookingUrl ?? ""} onChange={(event) => patch({ bookingUrl: event.target.value })} />
      </Grid>
      <Grid size={4}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} type="number" label={t("travelPlanner:fields.cost")} value={costText} slotProps={{ htmlInput: { min: 0, step: "any" } }}
          onChange={(event) => patch({ costAmount: event.target.value === "" ? null : Number(event.target.value) })} />
      </Grid>
      <Grid size={4}>
        <TextField fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.currency")} value={draft.currencyCode ?? ""} slotProps={{ htmlInput: { maxLength: 3 } }}
          onChange={(event) => patch({ currencyCode: event.target.value.toUpperCase() })} />
      </Grid>
      <Grid size={4}>
        <TextField select fullWidth size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.status")} value={draft.status} onChange={(event) => patch({ status: event.target.value as LegStatus })}>
          {LEG_STATUSES.map((status) => <MenuItem key={status} value={status}>{t(`travelPlanner:legStatuses.${status}`)}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid size={12}>
        <TextField fullWidth multiline minRows={2} size="small" disabled={fieldsDisabled} label={t("travelPlanner:fields.notes")} value={draft.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
      </Grid>
      {props.mode === "edit" && !props.readOnly && (
        <>
          <Grid size={12}>
            <Typography variant="caption" color="text.secondary">
              {t("travelPlanner:legs.routeInfo", {
                source: props.leg.routeSource,
                distance: props.leg.distanceMeters ? Math.round(props.leg.distanceMeters / 1000) : "-",
                minutes: props.leg.durationSeconds ? Math.round(props.leg.durationSeconds / 60) : "-",
              })}
            </Typography>
          </Grid>
          <Grid size={12} container spacing={1}>
            <Grid><Button color="error" disabled={props.busy} onClick={props.onRemove}>{t("travelPlanner:actions.delete")}</Button></Grid>
            <Grid><Button disabled={props.busy} onClick={props.onComputeRoute}>{t("travelPlanner:legs.computeRoute")}</Button></Grid>
          </Grid>
        </>
      )}
      <Grid size={12} container spacing={1} sx={{ justifyContent: "end" }}>
        <Grid><Button disabled={props.busy} onClick={props.onClose}>{t(props.mode === "create" ? "travelPlanner:actions.discard" : "travelPlanner:actions.close")}</Button></Grid>
        {!props.readOnly && <Grid><Button type="submit" variant="contained" disabled={fieldsDisabled || (props.mode === "create" && draft.fromStopId === draft.toStopId)}>{t(props.mode === "create" ? "travelPlanner:actions.saveDraft" : "travelPlanner:actions.save")}</Button></Grid>}
      </Grid>
    </Grid>
  );
};
