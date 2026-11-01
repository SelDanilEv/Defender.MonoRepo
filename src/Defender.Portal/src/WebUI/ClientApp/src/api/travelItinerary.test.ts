import APICallWrapper from "src/api/APIWrapper/APICallWrapper";
import {
  ItineraryApiError,
  STOP_HAS_LEGS_CODE,
  TravelItinerary,
  VERSION_CONFLICT_CODE,
  travelGeoApi,
  travelItineraryApi,
} from "src/api/travelItinerary";

vi.mock("src/api/APIWrapper/APICallWrapper", () => ({ default: vi.fn() }));

const wrapper = vi.mocked(APICallWrapper);
const EVENT_ID = "11111111-1111-4111-8111-111111111111";

const respondWith = (value: unknown) => {
  wrapper.mockImplementationOnce(async ({ onSuccess }) => {
    await onSuccess?.(new Response(JSON.stringify(value), { status: 200 }));
  });
};

const failWith = (failure: Record<string, unknown>) => {
  wrapper.mockImplementationOnce(async ({ onFailure }) => {
    await onFailure?.(failure as never);
  });
};

const lastCall = () => wrapper.mock.calls.at(-1)![0];
const lastBody = () => JSON.parse(lastCall().options.body as string);

describe("travelItineraryApi", () => {
  beforeEach(() => wrapper.mockReset());

  test("get_WhenCalled_UsesPortalItineraryPathWithGet", async () => {
    const itinerary = { id: "i", version: 0 } as TravelItinerary;
    respondWith(itinerary);

    await expect(travelItineraryApi.get(EVENT_ID)).resolves.toEqual(itinerary);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary`);
    expect(lastCall().options.method).toBe("GET");
  });

  test("addStop_WhenCalled_PostsExpectedVersionWithStop", async () => {
    respondWith({ version: 4 });
    const stop = { name: "Tbilisi", kind: "City" as const, location: { lat: 41.69, lng: 44.8 } };

    await travelItineraryApi.addStop(EVENT_ID, 3, stop as never);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary/stops`);
    expect(lastCall().options.method).toBe("POST");
    expect(lastBody()).toEqual({ expectedVersion: 3, stop });
  });

  test("removeStop_WhenCascade_SendsCascadeQueryAndVersionedDeleteBody", async () => {
    respondWith({ version: 5 });

    await travelItineraryApi.removeStop(EVENT_ID, "stop-1", 4, true);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary/stops/stop-1?cascade=true`);
    expect(lastCall().options.method).toBe("DELETE");
    expect(lastBody()).toEqual({ expectedVersion: 4 });
  });

  test("reorderStops_WhenCalled_PostsFullOrderedIdList", async () => {
    respondWith({ version: 2 });

    await travelItineraryApi.reorderStops(EVENT_ID, 1, ["b", "a"]);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary/stops/reorder`);
    expect(lastBody()).toEqual({ expectedVersion: 1, stopIds: ["b", "a"] });
  });

  test("computeLegRoute_WhenCalled_PostsToLegRoutePath", async () => {
    respondWith({ version: 2 });

    await travelItineraryApi.computeLegRoute(EVENT_ID, "leg-1", 1);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary/legs/leg-1/route`);
    expect(lastBody()).toEqual({ expectedVersion: 1 });
  });

  test("updateLeg_WhenCalled_PutsLegWithExpectedVersion", async () => {
    respondWith({ version: 3 });
    const leg = { fromStopId: "a", toStopId: "b", mode: "Flight" as const, status: "Booked" as const };

    await travelItineraryApi.updateLeg(EVENT_ID, "leg-1", 2, leg);

    expect(lastCall().url).toBe(`/api/travelcalendar/events/${EVENT_ID}/itinerary/legs/leg-1`);
    expect(lastCall().options.method).toBe("PUT");
    expect(lastBody()).toEqual({ expectedVersion: 2, leg });
  });

  test("updateStop_WhenVersionConflict_RejectsWithConflictErrorCarryingCurrentVersion", async () => {
    failWith({ status: 409, code: VERSION_CONFLICT_CODE, detail: "conflict", currentVersion: 7 });

    const error = await travelItineraryApi.updateStop(EVENT_ID, "s", 3, {} as never).catch((e) => e);

    expect(error).toBeInstanceOf(ItineraryApiError);
    expect(error.isVersionConflict).toBe(true);
    expect(error.currentVersion).toBe(7);
    expect(error.isStopHasLegs).toBe(false);
  });

  test("removeStop_WhenStopHasLegs_RejectsWithStopHasLegsError", async () => {
    failWith({ status: 409, code: STOP_HAS_LEGS_CODE, detail: "has legs" });

    const error = await travelItineraryApi.removeStop(EVENT_ID, "s", 3).catch((e) => e);

    expect(error.isStopHasLegs).toBe(true);
    expect(error.isVersionConflict).toBe(false);
  });
});

describe("travelGeoApi", () => {
  beforeEach(() => wrapper.mockReset());

  test("search_WhenOptionsGiven_EncodesQueryAndOptionalParameters", async () => {
    respondWith([]);
    const options = { lat: 41.7, lon: 44.8, limit: 5, lang: "ru", autocomplete: true };

    await travelGeoApi.search("Tbilisi hotel", options);

    expect(lastCall().url).toBe("/api/travelcalendar/geo/search?q=Tbilisi+hotel&lat=41.7&lon=44.8&limit=5&lang=ru&autocomplete=true");
  });

  test("search_WhenAutocompleteOmitted_LeavesServiceDefaultUnchanged", async () => {
    respondWith([]);

    await travelGeoApi.search("Warsaw");

    expect(lastCall().url).toBe("/api/travelcalendar/geo/search?q=Warsaw");
  });

  test("search_WhenAutocompleteIsFalse_ForwardsExplicitFalse", async () => {
    respondWith([]);

    await travelGeoApi.search("Warsaw", { autocomplete: false });

    expect(lastCall().url).toBe("/api/travelcalendar/geo/search?q=Warsaw&autocomplete=false");
  });

  test("reverse_WhenCalled_UsesLatAndLngQuery", async () => {
    respondWith({ name: "x" });

    await travelGeoApi.reverse({ lat: 1.5, lng: 2.5 });

    expect(lastCall().url).toBe("/api/travelcalendar/geo/reverse?lat=1.5&lng=2.5");
  });

  test("route_WhenCalled_PostsPreviewRequest", async () => {
    respondWith({ geometry: "" });
    const request = { mode: "Car" as const, points: [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }] };

    await travelGeoApi.route(request);

    expect(lastCall().url).toBe("/api/travelcalendar/geo/route");
    expect(lastBody()).toEqual(request);
  });
});
