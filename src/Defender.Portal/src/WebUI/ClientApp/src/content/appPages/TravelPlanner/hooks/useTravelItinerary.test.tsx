import { act, renderHook, waitFor } from "@testing-library/react";

import { ItineraryApiError, travelItineraryApi } from "src/api/travelItinerary";
import type { ItineraryStopInput, TravelItinerary } from "src/api/travelItinerary";
import { exampleItinerary } from "../mocks/exampleItinerary";
import { useTravelItinerary } from "./useTravelItinerary";

vi.mock("src/appUtils", () => ({ default: () => ({}) }));

vi.mock("src/api/travelItinerary", async (importOriginal) => {
  const original = await importOriginal<typeof import("src/api/travelItinerary")>();
  return {
    ...original,
    travelItineraryApi: {
      get: vi.fn(),
      replace: vi.fn(),
      addStop: vi.fn(),
      updateStop: vi.fn(),
      removeStop: vi.fn(),
      reorderStops: vi.fn(),
      addLeg: vi.fn(),
      updateLeg: vi.fn(),
      removeLeg: vi.fn(),
      computeLegRoute: vi.fn(),
      addPlace: vi.fn(),
      updatePlace: vi.fn(),
      removePlace: vi.fn(),
    },
  };
});

const api = vi.mocked(travelItineraryApi);

describe("useTravelItinerary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.get.mockResolvedValue(exampleItinerary);
  });

  test("addStop_WhenLinkCreationFails_ReturnsPersistedStopAndLinkError", async () => {
    const input: ItineraryStopInput = {
      name: "Tbilisi",
      kind: "City",
      location: { lat: 41.6938, lng: 44.8015 },
      address: null,
      timeZoneId: "Asia/Tbilisi",
      arriveAt: null,
      departAt: null,
      notes: null,
      hotelRef: null,
    };
    const savedStop = { id: "new-stop", order: 4, ...input };
    const withStop: TravelItinerary = { ...exampleItinerary, version: 2, stops: [...exampleItinerary.stops, savedStop] };
    api.addStop.mockResolvedValueOnce(withStop);
    api.addLeg.mockRejectedValueOnce(new ItineraryApiError({ status: 500, detail: "link failed" }));
    const { result } = renderHook(() => useTravelItinerary(exampleItinerary.eventId));
    await waitFor(() => expect(result.current.itinerary?.version).toBe(1));

    let mutationResult: TravelItinerary | null = null;
    await act(async () => { mutationResult = await result.current.addStop(input, true); });

    expect(mutationResult?.version).toBe(2);
    expect(mutationResult?.stops.some((stop) => stop.id === "new-stop")).toBe(true);
    expect(result.current.itinerary?.stops.some((stop) => stop.id === "new-stop")).toBe(true);
    expect(result.current.error).toEqual({ kind: "linkFailed" });
    expect(api.addStop).toHaveBeenCalledTimes(1);
    expect(api.addLeg).toHaveBeenCalledTimes(1);
  });
});
