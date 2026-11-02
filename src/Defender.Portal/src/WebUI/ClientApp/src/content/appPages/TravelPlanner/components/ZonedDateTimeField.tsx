import { useEffect, useState } from "react";
import { TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import { formatInZone, fromLocalInputValue, isValidTimeZone, toLocalInputValue } from "../timeZoneDisplay";

export interface ZonedDateTimeFieldProps {
  label: string;
  value: string | null | undefined;
  timeZoneId: string | null | undefined;
  onChange: (iso: string | null) => void;
  disabled?: boolean;
}

export const ZonedDateTimeField = ({ label, value, timeZoneId, onChange, disabled }: ZonedDateTimeFieldProps) => {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(toLocalInputValue(value, timeZoneId));

  useEffect(() => {
    setText(toLocalInputValue(value, timeZoneId));
  }, [value, timeZoneId]);

  const zoneHint = isValidTimeZone(timeZoneId)
    ? `${timeZoneId}${value ? `: ${formatInZone(value, timeZoneId, i18n.language)}` : ""}`
    : t("travelPlanner:fields.noTimeZone");

  return (
    <TextField
      fullWidth
      size="small"
      type="datetime-local"
      label={label}
      disabled={disabled}
      value={text}
      helperText={zoneHint}
      slotProps={{ inputLabel: { shrink: true } }}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        if (next === "") onChange(null);
        else {
          const iso = fromLocalInputValue(next, timeZoneId);
          if (iso) onChange(iso);
        }
      }}
    />
  );
};
