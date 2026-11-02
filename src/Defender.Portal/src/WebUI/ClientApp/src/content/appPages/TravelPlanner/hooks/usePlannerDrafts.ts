import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { travelGeoApi } from "src/api/travelItinerary";
import type { GeoPoint, GeoSearchResult, ItineraryPlaceInput, ItineraryStop, ItineraryStopInput } from "src/api/travelItinerary";
import { defaultLegMode } from "../defaultLegMode";
import type { PickMode, PlannerDraft, PlannerMapDraft } from "../selection";

const coordinateLabel = (point: GeoPoint) => `${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`;

const stopInputFromResult = (result: GeoSearchResult): ItineraryStopInput => ({
  name: result.name,
  kind: result.suggestedKind,
  location: result.location,
  address: result.label ?? null,
  timeZoneId: result.timeZoneId ?? null,
  arriveAt: null,
  departAt: null,
  notes: null,
  hotelRef: null,
});

const placeInputFromResult = (result: GeoSearchResult | null, point: GeoPoint): ItineraryPlaceInput => ({
  name: result?.name ?? coordinateLabel(point),
  location: point,
  category: null,
  nearStopId: null,
  plannedStart: null,
  plannedDurationMinutes: null,
  isMustVisit: false,
  isVisited: false,
  url: null,
  notes: null,
});

const stopInputFromPoint = (point: GeoPoint) => ({
  name: coordinateLabel(point),
  kind: "Place" as const,
  location: point,
  address: null,
  timeZoneId: null,
  arriveAt: null,
  departAt: null,
  notes: null,
  hotelRef: null,
});

export const usePlannerDrafts = (stops: ItineraryStop[]) => {
  const [draft, setDraft] = useState<PlannerDraft | null>(null);
  const [connectingFromStopId, setConnectingFromStopId] = useState<string | null>(null);
  const reverseLookupVersion = useRef(0);

  useEffect(() => () => { reverseLookupVersion.current += 1; }, []);

  const cancelPendingPick = useCallback(() => {
    reverseLookupVersion.current += 1;
    setConnectingFromStopId(null);
  }, []);

  const selectSearchResult = useCallback((result: GeoSearchResult, mode: PickMode) => {
    cancelPendingPick();
    setConnectingFromStopId(null);
    if (mode === "place") {
      setDraft({ type: "place", input: placeInputFromResult(result, result.location) });
      return;
    }
    setDraft({ type: "stop", input: stopInputFromResult(result), connectToPrevious: true });
  }, [cancelPendingPick]);

  const pickLocation = useCallback(async (point: GeoPoint, mode: PickMode) => {
    if (mode !== "stop" && mode !== "place") return;

    const requestVersion = ++reverseLookupVersion.current;
    const fallbackName = coordinateLabel(point);
    setConnectingFromStopId(null);
    setDraft(mode === "place"
      ? { type: "place", input: placeInputFromResult(null, point) }
      : { type: "stop", input: stopInputFromPoint(point), connectToPrevious: true });

    let result: GeoSearchResult;
    try {
      result = await travelGeoApi.reverse(point);
    } catch {
      return;
    }

    if (reverseLookupVersion.current !== requestVersion) return;
    setDraft((current) => {
      if (!current || current.type !== mode || current.input.name !== fallbackName) return current;
      if (current.type === "place") return { type: "place", input: placeInputFromResult(result, point) };
      return { type: "stop", input: { ...stopInputFromResult(result), location: point }, connectToPrevious: current.connectToPrevious };
    });
  }, []);

  const connectStop = useCallback((stopId: string, mode: PickMode, stops: ItineraryStop[]) => {
    if (mode !== "connect") return false;
    if (!connectingFromStopId) {
      setConnectingFromStopId(stopId);
      return false;
    }
    if (connectingFromStopId === stopId) {
      setConnectingFromStopId(null);
      return false;
    }

    const fromStop = stops.find((stop) => stop.id === connectingFromStopId);
    const toStop = stops.find((stop) => stop.id === stopId);
    setConnectingFromStopId(null);
    if (!fromStop || !toStop) return false;

    cancelPendingPick();
    setDraft({
      type: "leg",
      input: {
        fromStopId: fromStop.id,
        toStopId: toStop.id,
        mode: defaultLegMode(fromStop.kind, toStop.kind),
        status: "Idea",
      },
    });
    return true;
  }, [cancelPendingPick, connectingFromStopId]);

  const updateDraft = useCallback((next: PlannerDraft) => {
    cancelPendingPick();
    setDraft(next);
  }, [cancelPendingPick]);

  const discardDraft = useCallback(() => {
    cancelPendingPick();
    setDraft(null);
    setConnectingFromStopId(null);
  }, [cancelPendingPick]);

  const mapDraft = useMemo<PlannerMapDraft | null>(() => {
    if (!draft) return null;
    if (draft.type === "leg") {
      const fromStop = stops.find((stop) => stop.id === draft.input.fromStopId);
      const toStop = stops.find((stop) => stop.id === draft.input.toStopId);
      if (!fromStop || !toStop) return null;
      return {
        type: "leg",
        from: fromStop.location,
        to: toStop.location,
      };
    }
    return { type: draft.type, name: draft.input.name, location: draft.input.location };
  }, [draft, stops]);

  return {
    draft,
    mapDraft,
    connectingFromStopId,
    cancelPendingPick,
    selectSearchResult,
    pickLocation,
    connectStop,
    updateDraft,
    discardDraft,
  };
};
