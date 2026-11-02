import { act, renderHook } from "@testing-library/react";
import { MAP_VISIBILITY_STORAGE_KEY, readStoredMapVisibility, useMapVisibility } from "./useMapVisibility";

describe("useMapVisibility", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  test("useMapVisibility_WhenNothingStored_DefaultsMapVisible", () => {
    expect(renderHook(() => useMapVisibility()).result.current.mapVisible).toBe(true);
  });

  test("useMapVisibility_WhenNothingStored_UsesTheDefault", () => {
    expect(renderHook(() => useMapVisibility(true)).result.current.mapVisible).toBe(true);
    expect(renderHook(() => useMapVisibility(false)).result.current.mapVisible).toBe(false);
  });

  test("useMapVisibility_WhenToggled_PersistsTheChoiceForTheNextVisit", () => {
    const first = renderHook(() => useMapVisibility(true));

    act(() => first.result.current.toggleMap());

    expect(first.result.current.mapVisible).toBe(false);
    expect(window.localStorage.getItem(MAP_VISIBILITY_STORAGE_KEY)).toBe("false");
    expect(renderHook(() => useMapVisibility(true)).result.current.mapVisible).toBe(false);
  });

  test("useMapVisibility_WhenStoredChoiceExists_OverridesTheDefault", () => {
    window.localStorage.setItem(MAP_VISIBILITY_STORAGE_KEY, "true");

    expect(renderHook(() => useMapVisibility(false)).result.current.mapVisible).toBe(true);
  });

  test("useMapVisibility_WhenStorageThrows_StillTogglesInMemory", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    const hook = renderHook(() => useMapVisibility(true));

    act(() => hook.result.current.toggleMap());

    expect(hook.result.current.mapVisible).toBe(false);
    expect(readStoredMapVisibility()).toBeNull();
  });
});
