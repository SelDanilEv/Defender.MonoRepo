import { useCallback, useEffect, useRef, useState } from "react";
import useUtils from "src/appUtils";
import {
  ItineraryApiError,
  ItineraryLegInput,
  ItineraryPlaceInput,
  ItineraryStopInput,
  TravelItinerary,
  travelItineraryApi,
} from "src/api/travelItinerary";
import { defaultLegMode } from "../defaultLegMode";

export type PlannerErrorKind = "load" | "conflict" | "stopHasLegs" | "failed" | "linkFailed";

export interface PlannerError {
  kind: PlannerErrorKind;
  detail?: string;
}

const toPlannerError = (error: unknown, fallback: PlannerErrorKind): PlannerError => {
  if (error instanceof ItineraryApiError) {
    if (error.isVersionConflict) return { kind: "conflict", detail: error.message };
    if (error.isStopHasLegs) return { kind: "stopHasLegs", detail: error.message };
    return { kind: fallback, detail: error.message };
  }
  return { kind: fallback };
};

export const useTravelItinerary = (eventId: string) => {
  const utils = useUtils();
  const utilsRef = useRef(utils);
  utilsRef.current = utils;

  const [itinerary, setItinerary] = useState<TravelItinerary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PlannerError | null>(null);
  const itineraryRef = useRef<TravelItinerary | null>(null);

  const apply = useCallback((next: TravelItinerary) => {
    itineraryRef.current = next;
    setItinerary(next);
    return next;
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      apply(await travelItineraryApi.get(eventId, utilsRef.current));
      setError(null);
    } catch (failure) {
      setError(toPlannerError(failure, "load"));
    } finally {
      setLoading(false);
    }
  }, [apply, eventId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const mutate = useCallback(async (operation: (current: TravelItinerary) => Promise<TravelItinerary>, manageBusy = true) => {
    const current = itineraryRef.current;
    if (!current) return null;
    if (manageBusy) setBusy(true);
    try {
      const next = apply(await operation(current));
      setError(null);
      return next;
    } catch (failure) {
      const plannerError = toPlannerError(failure, "failed");
      setError(plannerError);
      if (plannerError.kind === "conflict") {
        try {
          apply(await travelItineraryApi.get(eventId, utilsRef.current));
        } catch {
          // the conflict message stays visible
        }
      }
      return null;
    } finally {
      if (manageBusy) setBusy(false);
    }
  }, [apply, eventId]);

  const api = travelItineraryApi;
  const u = () => utilsRef.current;

  const addStop = useCallback(async (stop: ItineraryStopInput, linkToPrevious = true) => {
    const before = itineraryRef.current;
    const previous = before ? [...before.stops].sort((a, b) => a.order - b.order).at(-1) : undefined;
    setBusy(true);
    try {
      const added = await mutate((current) => api.addStop(eventId, current.version, stop, u()), false);
      if (!added || !before || !linkToPrevious || !previous) return added;
      const created = added.stops.find((candidate) => !before.stops.some((existing) => existing.id === candidate.id));
      if (!created) return added;
      const linked = await mutate((current) => api.addLeg(eventId, current.version, {
        fromStopId: previous.id,
        toStopId: created.id,
        mode: defaultLegMode(previous.kind, created.kind),
        status: "Idea",
      }, u()), false);
      if (linked) return linked;

      setError((current) => current?.kind === "conflict" ? current : { kind: "linkFailed" });
      return itineraryRef.current ?? added;
    } finally {
      setBusy(false);
    }
  }, [api, eventId, mutate]);

  return {
    itinerary,
    loading,
    busy,
    error,
    dismissError: () => setError(null),
    reload,
    addStop,
    updateStop: (stopId: string, stop: ItineraryStopInput) => mutate((c) => api.updateStop(eventId, stopId, c.version, stop, u())),
    removeStop: (stopId: string, cascade = false) => mutate((c) => api.removeStop(eventId, stopId, c.version, cascade, u())),
    reorderStops: (stopIds: string[]) => mutate((c) => api.reorderStops(eventId, c.version, stopIds, u())),
    addLeg: (leg: ItineraryLegInput) => mutate((c) => api.addLeg(eventId, c.version, leg, u())),
    updateLeg: (legId: string, leg: ItineraryLegInput) => mutate((c) => api.updateLeg(eventId, legId, c.version, leg, u())),
    removeLeg: (legId: string) => mutate((c) => api.removeLeg(eventId, legId, c.version, u())),
    computeLegRoute: (legId: string) => mutate((c) => api.computeLegRoute(eventId, legId, c.version, u())),
    addPlace: (place: ItineraryPlaceInput) => mutate((c) => api.addPlace(eventId, c.version, place, u())),
    updatePlace: (placeId: string, place: ItineraryPlaceInput) => mutate((c) => api.updatePlace(eventId, placeId, c.version, place, u())),
    removePlace: (placeId: string) => mutate((c) => api.removePlace(eventId, placeId, c.version, u())),
  };
};

export type TravelItineraryController = ReturnType<typeof useTravelItinerary>;
