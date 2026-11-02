import { useEffect, useState } from "react";
import { Button, MenuItem, TextField } from "@mui/material";
import Grid from "@mui/material/Grid";
import { useTranslation } from "react-i18next";
import { ItineraryStop, ItineraryStopInput, STOP_KINDS, StopKind, toStopInput } from "src/api/travelItinerary";
import { ZonedDateTimeField } from "./ZonedDateTimeField";

export interface StopEditorProps {
  stop: ItineraryStop;
  busy?: boolean;
  readOnly?: boolean;
  onSave: (stop: ItineraryStopInput) => void;
  onClose: () => void;
}

const emptyToNull = (value: string | null | undefined) => (value && value.trim() !== "" ? value : null);

export const StopEditor = ({ stop, busy, readOnly, onSave, onClose }: StopEditorProps) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ItineraryStop>(stop);

  useEffect(() => {
    setDraft(stop);
  }, [stop]);

  const patch = (changes: Partial<ItineraryStop>) => setDraft((current) => ({ ...current, ...changes }));

  return (
    <Grid container spacing={1.5} component="form" aria-label={t("travelPlanner:stops.edit")}
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || readOnly) return;
        onSave(toStopInput({ ...draft, name: draft.name.trim(), address: emptyToNull(draft.address), notes: emptyToNull(draft.notes), hotelRef: emptyToNull(draft.hotelRef), timeZoneId: emptyToNull(draft.timeZoneId) }));
      }}>
      <Grid size={12}>
        <TextField fullWidth size="small" required disabled={busy || readOnly} label={t("travelPlanner:fields.name")} value={draft.name} onChange={(event) => patch({ name: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <TextField select fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.kind")} value={draft.kind} onChange={(event) => patch({ kind: event.target.value as StopKind })}>
          {STOP_KINDS.map((kind) => <MenuItem key={kind} value={kind}>{t(`travelPlanner:stopKinds.${kind}`)}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid size={6}>
        <TextField fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.timeZone")} value={draft.timeZoneId ?? ""} onChange={(event) => patch({ timeZoneId: event.target.value })} />
      </Grid>
      <Grid size={12}>
        <TextField fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.address")} value={draft.address ?? ""} onChange={(event) => patch({ address: event.target.value })} />
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.arriveAt")} value={draft.arriveAt} timeZoneId={draft.timeZoneId} disabled={busy || readOnly} onChange={(iso) => patch({ arriveAt: iso })} />
      </Grid>
      <Grid size={6}>
        <ZonedDateTimeField label={t("travelPlanner:fields.departAt")} value={draft.departAt} timeZoneId={draft.timeZoneId} disabled={busy || readOnly} onChange={(iso) => patch({ departAt: iso })} />
      </Grid>
      {draft.kind === "Hotel" && (
        <Grid size={12}>
          <TextField fullWidth size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.hotelRef")} value={draft.hotelRef ?? ""} onChange={(event) => patch({ hotelRef: event.target.value })} />
        </Grid>
      )}
      <Grid size={12}>
        <TextField fullWidth multiline minRows={2} size="small" disabled={busy || readOnly} label={t("travelPlanner:fields.notes")} value={draft.notes ?? ""} onChange={(event) => patch({ notes: event.target.value })} />
      </Grid>
      <Grid size={12} container spacing={1} sx={{ justifyContent: "end" }}>
        <Grid><Button onClick={onClose}>{t("travelPlanner:actions.close")}</Button></Grid>
        {!readOnly && <Grid><Button type="submit" variant="contained" disabled={busy || draft.name.trim() === ""}>{t("travelPlanner:actions.save")}</Button></Grid>}
      </Grid>
    </Grid>
  );
};
