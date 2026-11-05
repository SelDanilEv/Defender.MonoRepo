import { useState } from "react";
import { Chip, IconButton, Typography, useTheme } from "@mui/material";
import AppTooltip from "src/components/AppTooltip";
import Grid from "@mui/material/Grid";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import { useTranslation } from "react-i18next";
import type { ItineraryLeg, ItineraryStop, ItineraryWarning } from "src/api/travelItinerary";
import { TransportModeIcon } from "../TransportModeIcon";
import type { LegDirection } from "../legDirection";
import { getLegDirectionStyle } from "../legDirectionStyle";
import type { PlannerSelection } from "../selection";
import { MutedText } from "./MutedText";
import { WarningIndicator, warningsFor } from "./WarningIndicator";

export const reorderIds = (ids: string[], fromId: string, toId: string): string[] => {
  const from = ids.indexOf(fromId);
  const to = ids.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, fromId);
  return next;
};

export interface StopListProps {
  stops: ItineraryStop[];
  legs: ItineraryLeg[];
  warnings: ItineraryWarning[];
  selection: PlannerSelection | null;
  directions?: Record<string, LegDirection>;
  canEdit?: boolean;
  disabled?: boolean;
  onSelect: (selection: PlannerSelection) => void;
  onReorder: (stopIds: string[]) => void;
  onRemoveStop: (stopId: string) => void;
}

export const StopList = ({ stops, legs, warnings, selection, directions = {}, canEdit = true, disabled, onSelect, onReorder, onRemoveStop }: StopListProps) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const ordered = [...stops].sort((a, b) => a.order - b.order);
  const ids = ordered.map((stop) => stop.id);

  return (
    <Grid container spacing={1} component="ol" sx={{ listStyle: "none", m: 0, p: 0 }} aria-label={t("travelPlanner:stops.title")}>
      {ordered.map((stop, index) => {
        const stopWarnings = warningsFor(warnings, { stopId: stop.id });
        const outgoing = legs.filter((leg) => leg.fromStopId === stop.id);
        return (
          <Grid key={stop.id} size={12} component="li">
            <Grid
              container
              spacing={1}
              draggable={!disabled}
              data-testid={`stop-row-${index + 1}`}
              onDragStart={() => setDraggedId(stop.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (draggedId && draggedId !== stop.id) onReorder(reorderIds(ids, draggedId, stop.id));
                setDraggedId(null);
              }}
              onDragEnd={() => setDraggedId(null)}
              sx={(theme) => ({
                p: 0.5,
                alignItems: "center",
                borderRadius: 1,
                border: `1px solid ${selection?.type === "stop" && selection.id === stop.id ? theme.palette.primary.main : theme.palette.divider}`,
                opacity: draggedId === stop.id ? 0.5 : 1,
              })}
            >
              {canEdit && <Grid><DragIndicatorIcon fontSize="small" color="disabled" /></Grid>}
              <Grid><Chip size="small" color="primary" label={index + 1} /></Grid>
              <Grid size="grow" onClick={() => onSelect({ type: "stop", id: stop.id })} sx={{ cursor: "pointer", minWidth: 0 }}>
                <Typography variant="body2" noWrap>{stop.name}</Typography>
                <MutedText>{t(`travelPlanner:stopKinds.${stop.kind}`)}</MutedText>
              </Grid>
              {stopWarnings.length > 0 && <Grid><WarningIndicator warnings={stopWarnings} /></Grid>}
              {canEdit && <Grid>
                <AppTooltip title={t("travelPlanner:stops.remove")}>
                  <span>
                    <IconButton size="small" disabled={disabled} aria-label={t("travelPlanner:stops.removeNamed", { name: stop.name })} onClick={() => onRemoveStop(stop.id)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </AppTooltip>
              </Grid>}
            </Grid>
            {outgoing.length > 0 && (
              <Grid container spacing={0.5} sx={{ pl: 4, py: 0.25 }}>
                {outgoing.map((leg) => {
                  const legWarnings = warningsFor(warnings, { legId: leg.id });
                  const style = getLegDirectionStyle(theme, directions[leg.id] ?? "local");
                  const selected = selection?.type === "leg" && selection.id === leg.id;
                  return (
                    <Grid key={leg.id} container spacing={0.25} size="auto" sx={{ alignItems: "center" }}>
                      <Grid>
                        <Chip
                          size="small"
                          variant={selected ? "filled" : "outlined"}
                          icon={<TransportModeIcon mode={leg.mode} />}
                          data-direction={directions[leg.id] ?? "local"}
                          label={t(`travelPlanner:modes.${leg.mode}`)}
                          onClick={() => onSelect({ type: "leg", id: leg.id })}
                          sx={{ borderColor: style.color, borderStyle: style.cssBorderStyle, borderWidth: 2 }}
                        />
                      </Grid>
                      {legWarnings.length > 0 && <Grid><WarningIndicator warnings={legWarnings} /></Grid>}
                    </Grid>
                  );
                })}
              </Grid>
            )}
          </Grid>
        );
      })}
    </Grid>
  );
};
