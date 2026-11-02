import { useEffect, useState } from "react";
import { Button, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import { ItineraryPlace, ItineraryPlaceInput, ItineraryStop, toPlaceInput } from "src/api/travelItinerary";
import { ZonedDateTimeField } from "./ZonedDateTimeField";

export interface PlaceEditorProps {
  place: ItineraryPlace;
  stops: ItineraryStop[];
  busy?: boolean;
  readOnly?: boolean;
  onSave: (place: ItineraryPlaceInput) => void;
  onRemove: () => void;
  onClose: () => void;
}

const emptyToNull = (value: string | null | undefined) => (value && value.trim() !== "" ? value.trim() : null);

export const PlaceEditor = ({ place, stops, busy, readOnly, onSave, onRemove, onClose }: PlaceEditorProps) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ItineraryPlace>(place);

  useEffect(() => {
    setDraft(place);
  }, [place]);

  const patch = (changes: Partial<ItineraryPlace>) => setDraft((current) => ({ ...current, ...changes }));
  const nearStop = stops.find((stop) => stop.id === draft.nearStopId);

  return (
    <Grid container spacing={1.5} component="form" aria-label={t("travelPlanner:places.edit")}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || readOnly) return;
        onSave(toPlaceInput({ ...draft, name: draft.name.trim(), category: emptyToNull(draft.category), url: emptyToNull(draft.url), notes: emptyToNull(draft.notes), nearStopId: draft.nearStopId || null }));
      }}>
      <Grid size={12}>
        <TextField fullWidth size="small" required disabled={busy || readOnly} label={t("travelPlanner:fields.name")} value={draft.name} onChange={(event) => patch({ name: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.category")} value={draft.category ?? ""} onChange={(event) => patch({ category: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField select fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.nearStop")} value={draft.nearStopId ?? ""} onChange={(event) => patch({ nearStopId: event.target.value || null })}>
          <MenuItem value="">{t("travelPlanner:fields.none")}</MenuItem>
          {stops.map((stop) => <MenuItem key={stop.id} value={stop.id}>{stop.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.plannedStart")} value={draft.plannedStart} timeZoneId={nearStop?.timeZoneId} disabled={busy || readOnly} onChange={(iso) => patch({ plannedStart: iso })} />
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={busy || readOnly} type="number" label={t("travelPlanner:fields.durationMinutes")} slotProps={{ htmlInput: { min: 0 } }}
          value={draft.plannedDurationMinutes ?? ""} onChange={(event) => patch({ plannedDurationMinutes: event.target.value === "" ? null : Number(event.target.value) })} />
      </Grid>
      <Grid size={12}>
        <TextField fullWidth size="small" disabled={busy || readOnly} type="url" label={t("travelPlanner:fields.url")} value={draft.url ?? ""} onChange={(event) => patch({ url: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <FormControlLabel control={<Checkbox checked={draft.isMustVisit} disabled={busy || readOnly} onChange={(event) => patch({ isMustVisit: event.target.checked })} />} label={t("travelPlanner:fields.mustVisit")} />
      </Grid>
      <Grid size={6}>
        <FormControlLabel control={<Checkbox checked={draft.isVisited} disabled={busy || readOnly} onChange={(event) => patch({ isVisited: event.target.checked })} />} label={t("travelPlanner:fields.visited")} />
      </Grid>
      <Grid size={12}>
        <TextField fullWidth multiline minRows={2} size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.notes")} value={draft.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
      </Grid>
      <Grid size={12} container spacing={1} sx={{ justifyContent: "space-between" }}>
        {!readOnly && <Grid><Button color="error" disabled={busy} onClick={onRemove}>{t("travelPlanner:actions.delete")}</Button></Grid>}
        <Grid container spacing={1}>
          <Grid><Button onClick={onClose}>{t("travelPlanner:actions.close")}</Button></Grid>
          {!readOnly && <Grid><Button type="submit" variant="contained" disabled={busy || draft.name.trim() === ""}>{t("travelPlanner:actions.save")}</Button></Grid>}
        </Grid>
      </Grid>
    </Grid>
  );
};
