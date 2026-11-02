import { Button, Checkbox, FormControlLabel, MenuItem, TextField, Typography } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import { STOP_KINDS, StopKind, ItineraryStop } from "src/api/travelItinerary";
import type { ItineraryPlaceInput, ItineraryStopInput } from "src/api/travelItinerary";
import type { PlannerDraft } from "../selection";
import { ZonedDateTimeField } from "./ZonedDateTimeField";

type EditablePlannerDraft = Exclude<PlannerDraft, { type: "leg" }>;

export interface PlannerDraftEditorProps {
  draft: EditablePlannerDraft;
  stops: ItineraryStop[];
  busy?: boolean;
  onDraftChange: (draft: EditablePlannerDraft) => void;
  onSave: () => void;
  onDiscard: () => void;
}

export const PlannerDraftEditor = ({ draft, stops, busy, onDraftChange, onSave, onDiscard }: PlannerDraftEditorProps) => {
  const { t } = useTranslation();

  if (draft.type === "stop") {
    const input = draft.input;
    const patch = (changes: Partial<ItineraryStopInput>) => onDraftChange({ ...draft, input: { ...input, ...changes } });

    return (
      <Grid container spacing={1.5} component="form" aria-label={t("travelPlanner:stops.create")}
        onSubmit={(event) => { event.preventDefault(); if (!busy) onSave(); }}>
        <Grid size={12}><Typography variant="h6" component="h2">{t("travelPlanner:stops.create")}</Typography></Grid>
        <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:fields.coordinates", { coordinates: `${input.location.lat.toFixed(4)}, ${input.location.lng.toFixed(4)}` })}</Typography></Grid>
        <Grid size={12}>
          <TextField fullWidth size="small" required disabled={busy} label={t("travelPlanner:fields.name")} value={input.name} onChange={(event) => patch({ name: event.target.value })} />
        </Grid>
        <Grid size={6}>
          <TextField select fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.kind")} value={input.kind} onChange={(event) => patch({ kind: event.target.value as StopKind })}>
            {STOP_KINDS.map((kind) => <MenuItem key={kind} value={kind}>{t(`travelPlanner:stopKinds.${kind}`)}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid size={6}>
          <TextField fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.timeZone")} value={input.timeZoneId ?? ""} onChange={(event) => patch({ timeZoneId: event.target.value })} />
        </Grid>
        <Grid size={12}>
          <TextField fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.address")} value={input.address ?? ""} onChange={(event) => patch({ address: event.target.value })} />
        </Grid>
        <Grid size={6}>
          <ZonedDateTimeField label={t("travelPlanner:fields.arriveAt")} value={input.arriveAt} timeZoneId={input.timeZoneId} disabled={busy} onChange={(arriveAt) => patch({ arriveAt })} />
        </Grid>
        <Grid size={6}>
          <ZonedDateTimeField label={t("travelPlanner:fields.departAt")} value={input.departAt} timeZoneId={input.timeZoneId} disabled={busy} onChange={(departAt) => patch({ departAt })} />
        </Grid>
        {input.kind === "Hotel" && (
          <Grid size={12}>
            <TextField fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.hotelRef")} value={input.hotelRef ?? ""} onChange={(event) => patch({ hotelRef: event.target.value })} />
          </Grid>
        )}
        <Grid size={12}>
          <TextField fullWidth multiline minRows={2} size="small" disabled={busy} label={t("travelPlanner:fields.notes")} value={input.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
        </Grid>
        <Grid size={12}>
          <FormControlLabel
            control={<Checkbox checked={draft.connectToPrevious} disabled={busy} onChange={(event) => onDraftChange({ ...draft, connectToPrevious: event.target.checked })} />}
            label={t("travelPlanner:actions.connectToPrevious")}
          />
        </Grid>
        <Grid size={12} container spacing={1} sx={{ justifyContent: "end" }}>
          <Grid><Button disabled={busy} onClick={onDiscard}>{t("travelPlanner:actions.discard")}</Button></Grid>
          <Grid><Button type="submit" variant="contained" disabled={busy || input.name.trim() === ""}>{t("travelPlanner:actions.saveDraft")}</Button></Grid>
        </Grid>
      </Grid>
    );
  }

  const input: ItineraryPlaceInput = draft.input;
  const patch = (changes: Partial<ItineraryPlaceInput>) => onDraftChange({ ...draft, input: { ...input, ...changes } });
  const nearStop = stops.find((stop) => stop.id === input.nearStopId);

  return (
    <Grid container spacing={1.5} component="form" aria-label={t("travelPlanner:places.create")}
      onSubmit={(event) => { event.preventDefault(); if (!busy) onSave(); }}>
      <Grid size={12}><Typography variant="h6" component="h2">{t("travelPlanner:places.create")}</Typography></Grid>
      <Grid size={12}><Typography variant="caption" color="text.secondary">{t("travelPlanner:fields.coordinates", { coordinates: `${input.location.lat.toFixed(4)}, ${input.location.lng.toFixed(4)}` })}</Typography></Grid>
      <Grid size={12}>
        <TextField fullWidth size="small" required disabled={busy} label={t("travelPlanner:fields.name")} value={input.name} onChange={(event) => patch({ name: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.category")} value={input.category ?? ""} onChange={(event) => patch({ category: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField select fullWidth size="small" disabled={busy} label={t("travelPlanner:fields.nearStop")} value={input.nearStopId ?? ""} onChange={(event) => patch({ nearStopId: event.target.value || null })}>
          <MenuItem value="">{t("travelPlanner:fields.none")}</MenuItem>
          {stops.map((stop) => <MenuItem key={stop.id} value={stop.id}>{stop.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.plannedStart")} value={input.plannedStart} timeZoneId={nearStop?.timeZoneId} disabled={busy} onChange={(plannedStart) => patch({ plannedStart })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={busy} type="number" label={t("travelPlanner:fields.durationMinutes")} slotProps={{ htmlInput: { min: 0 } }}
          value={input.plannedDurationMinutes ?? ""} onChange={(event) => patch({ plannedDurationMinutes: event.target.value === "" ? null : Number(event.target.value) })} />
      </Grid>
      <Grid size={12}>
        <TextField fullWidth size="small" disabled={busy} type="url" label={t("travelPlanner:fields.url")} value={input.url ?? ""} onChange={(event) => patch({ url: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <FormControlLabel control={<Checkbox checked={input.isMustVisit} disabled={busy} onChange={(event) => patch({ isMustVisit: event.target.checked })} />} label={t("travelPlanner:fields.mustVisit")} />
      </Grid>
      <Grid size={6}>
        <FormControlLabel control={<Checkbox checked={input.isVisited} disabled={busy} onChange={(event) => patch({ isVisited: event.target.checked })} />} label={t("travelPlanner:fields.visited")} />
      </Grid>
      <Grid size={12}>
        <TextField fullWidth multiline minRows={2} size="small" disabled={busy} label={t("travelPlanner:fields.notes")} value={input.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
      </Grid>
      <Grid size={12} container spacing={1} sx={{ justifyContent: "space-between" }}>
        <Grid><Button disabled={busy} onClick={onDiscard}>{t("travelPlanner:actions.discard")}</Button></Grid>
        <Grid><Button type="submit" variant="contained" disabled={busy || input.name.trim() === ""}>{t("travelPlanner:actions.saveDraft")}</Button></Grid>
      </Grid>
    </Grid>
  );
};
