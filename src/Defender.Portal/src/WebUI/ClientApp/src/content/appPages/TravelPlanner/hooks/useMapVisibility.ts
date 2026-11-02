import { useCallback, useState } from "react";

export const MAP_VISIBILITY_STORAGE_KEY = "travelPlanner:mapVisible";

export const readStoredMapVisibility = (): boolean | null => {
  try {
    const stored = window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY);
    return stored === "true" ? true : stored === "false" ? false : null;
  } catch {
    return null;
  }
};

const storeMapVisibility = (visible: boolean) => {
  try {
    window.localStorage.setItem(MAP_VISIBILITY_STORAGE_KEY, String(visible));
  } catch {
    // storage can be unavailable (private mode); the choice then lasts for this visit only
  }
};

export const useMapVisibility = (defaultVisible: boolean) => {
  const [mapVisible, setMapVisible] = useState<boolean>(() => readStoredMapVisibility() ?? defaultVisible);

  const toggleMap = useCallback(() => {
    const next = !mapVisible;
    setMapVisible(next);
    storeMapVisibility(next);
  }, [mapVisible]);

  return { mapVisible, toggleMap };
};
