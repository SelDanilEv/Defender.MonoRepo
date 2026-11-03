import { useCallback, useState } from "react";

export const GAP_VISIBILITY_STORAGE_KEY = "travelPlanner:gapsVisible";

export const readStoredVisibility = (storageKey: string): boolean | null => {
  try {
    const stored = window.localStorage.getItem(storageKey);
    return stored === "true" ? true : stored === "false" ? false : null;
  } catch {
    return null;
  }
};

const storeVisibility = (storageKey: string, visible: boolean) => {
  try {
    window.localStorage.setItem(storageKey, String(visible));
  } catch {
    // storage can be unavailable (private mode); the choice then lasts for this visit only
  }
};

export const useStoredVisibility = (storageKey: string, defaultVisible = true) => {
  const [visible, setVisibleState] = useState<boolean>(() => readStoredVisibility(storageKey) ?? defaultVisible);

  const setVisible = useCallback((next: boolean) => {
    setVisibleState(next);
    storeVisibility(storageKey, next);
  }, [storageKey]);

  return { visible, setVisible };
};
