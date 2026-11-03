import { useCallback } from "react";
import { readStoredVisibility, useStoredVisibility } from "./useStoredVisibility";

export const MAP_VISIBILITY_STORAGE_KEY = "travelPlanner:mapVisible";

export const readStoredMapVisibility = (): boolean | null => readStoredVisibility(MAP_VISIBILITY_STORAGE_KEY);

export const useMapVisibility = (defaultVisible = true) => {
  const { visible: mapVisible, setVisible } = useStoredVisibility(MAP_VISIBILITY_STORAGE_KEY, defaultVisible);

  const toggleMap = useCallback(() => setVisible(!mapVisible), [mapVisible, setVisible]);

  return { mapVisible, toggleMap };
};
