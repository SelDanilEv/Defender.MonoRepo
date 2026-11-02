import { expect, test as base, type Page, type TestInfo } from "@playwright/test";
import { romeItinerary } from "./fixtures/romeTrip";
import {
  capturePlannerScreenshot,
  installPlannerBrowserHarness,
  MAP_STYLE_URL,
  PLANNER_PATH,
  searchFixture,
  writePlannerEvidence,
  type PlannerBrowserHarness,
} from "./fixtures/travelPlannerBrowser";

type PlannerFixtures = {
  plannerHarness: PlannerBrowserHarness;
  plannerUserId: string;
};

const test = base.extend<PlannerFixtures>({
  plannerUserId: [romeItinerary.ownerUserId, { option: true }],
  plannerHarness: async ({ context, page, plannerUserId }, use) => {
    const harness = await installPlannerBrowserHarness(context, page, plannerUserId);
    await use(harness);
  },
});

const readerUserId = "cccccccc-0000-4000-8000-000000000002";

const openPlanner = async (page: Page) => {
  const styleResponsePromise = page.waitForResponse((response) => response.url() === MAP_STYLE_URL);
  await page.goto(PLANNER_PATH);
  await expect(page.getByTestId("travel-planner-page")).toBeVisible();
  const styleResponse = await styleResponsePromise;
  expect(styleResponse.status()).toBe(200);
};

const waitForPlannerMapPaint = async (page: Page) => {
  const canvas = page.getByTestId("planner-map").locator("canvas.maplibregl-canvas").first();
  await expect(canvas).toBeVisible();
  await expect.poll(() => canvas.evaluate((element) => element.width > 0 && element.height > 0)).toBe(true);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

const horizontalOverflow = (page: Page) => page.evaluate(() => ({
  scrollWidth: document.scrollingElement?.scrollWidth ?? 0,
  innerWidth: window.innerWidth,
}));

const assertRailScrollsInternally = async (page: Page) => {
  const rail = page.getByTestId("timeline-rail");
  const dimensions = await rail.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    scrollLeft: element.scrollLeft,
  }));
  expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.clientWidth);
  const firstCard = await rail.locator("[data-testid^='timeline-entry-']").first().boundingBox();
  expect(firstCard).not.toBeNull();
  expect(firstCard!.width).toBeGreaterThanOrEqual(220);
  await expect(page.getByRole("button", { name: "Scroll timeline left" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Scroll timeline right" })).toBeVisible();

  await page.getByRole("button", { name: "Scroll timeline right" }).click();
  await expect.poll(() => rail.evaluate((element) => element.scrollLeft)).toBeGreaterThan(dimensions.scrollLeft);
  const scrolledRight = await rail.evaluate((element) => element.scrollLeft);
  await page.getByRole("button", { name: "Scroll timeline left" }).click();
  await expect.poll(() => rail.evaluate((element) => element.scrollLeft)).toBeLessThan(scrolledRight);
};

const assertDefaultCollapsedPanels = async (page: Page, layout: "tabs" | "columns") => {
  if (layout === "tabs") {
    await page.getByRole("tab", { name: "Stops" }).click();
  }
  await expect(page.getByRole("button", { name: "Manage stops" })).toHaveAttribute("aria-expanded", "false");

  if (layout === "tabs") {
    await page.getByRole("tab", { name: "Trip totals" }).click();
  }
  await expect(page.getByRole("button", { name: "Trip totals" })).toHaveAttribute("aria-expanded", "false");

  if (layout === "tabs") {
    await page.getByRole("tab", { name: "Trip timeline" }).click();
  }
};

const assertNoUnexpectedBrowserEffects = async (page: Page, harness: PlannerBrowserHarness, testInfo: TestInfo) => {
  await writePlannerEvidence(page, harness, testInfo);
  expect(harness.pageErrors).toEqual([]);
  expect(harness.consoleMessages.filter((message) => /CONTEXT_LOST_WEBGL/.test(message.text))).toEqual([]);
  const unexpectedConsoleErrors = harness.consoleMessages.filter((message) => {
    if (message.type !== "error") return false;
    return !harness.apiRequests.some((request) => request.status === 409 && message.url.includes(request.path));
  });
  expect(unexpectedConsoleErrors).toEqual([]);
  expect(harness.networkDecisions.filter((decision) => decision.action === "blocked-external")).toEqual([]);
  expect(harness.apiRequests.filter((request) => request.status !== 200 && request.status !== 409)).toEqual([]);
};

test.afterEach(async ({ page, plannerHarness }, testInfo) => {
  await assertNoUnexpectedBrowserEffects(page, plannerHarness, testInfo);
});

test.describe("travel planner responsive layout", () => {
  test("desktop1440x900_WhenLoaded_ShowsMapAboveScrollableTimelineAndCollapsedPanels", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeVisible();
    await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
    await assertDefaultCollapsedPanels(page, "tabs");

    const map = await page.getByTestId("planner-map-pane").boundingBox();
    const panels = await page.getByTestId("planner-panel-scroll").boundingBox();
    expect(map).not.toBeNull();
    expect(panels).not.toBeNull();
    expect(map!.y).toBeLessThan(panels!.y);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "desktop-1440x900");
    await assertRailScrollsInternally(page);

    const overflow = await horizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });

  test("mobile375x812_WhenLoaded_ShowsMapAboveTimelineWithoutPageOverflow", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeVisible();
    await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
    await assertDefaultCollapsedPanels(page, "columns");

    const map = await page.getByTestId("planner-map-pane").boundingBox();
    const timeline = await page.getByTestId("planner-column-timeline").boundingBox();
    expect(map).not.toBeNull();
    expect(timeline).not.toBeNull();
    expect(map!.y).toBeLessThan(timeline!.y);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "mobile-375x812");
    await assertRailScrollsInternally(page);

    const overflow = await horizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });

  test("landscape812x375_WhenOpened_KeepsControlsReachableWithoutPageOverflow", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 812, height: 375 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeVisible();
    await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
    const map = await page.getByTestId("planner-map-pane").boundingBox();
    const timeline = await page.getByTestId("planner-column-timeline").boundingBox();
    expect(map).not.toBeNull();
    expect(timeline).not.toBeNull();
    expect(map!.y).toBeLessThan(timeline!.y);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "landscape-812x375");
    await expect(page.getByRole("button", { name: "Scroll timeline left" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Scroll timeline right" })).toBeVisible();
    await assertRailScrollsInternally(page);

    const overflow = await horizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});

test("timelineCard_WhenActivatedByEnterAndSpace_FocusesMapWithReducedMotion", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPlanner(page);

  await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  await page.getByTestId("timeline-entry-stay-1").getByRole("button").press("Enter");
  await expect(page.getByTestId("stop-marker-2")).toHaveAttribute("aria-pressed", "true");
  const editorDrawer = page.getByTestId("editor-drawer");
  await expect(editorDrawer).toHaveClass(/MuiDrawer-anchorRight/);
  await expect(page.getByRole("form", { name: "Edit stop" }).getByLabel("Name")).toBeVisible();

  await page.getByTestId("timeline-entry-stay-3").getByRole("button").press("Space");
  await expect(page.getByTestId("stop-marker-3")).toHaveAttribute("aria-pressed", "true");

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(editorDrawer).toHaveClass(/MuiDrawer-anchorBottom/);
  await expect(page.getByRole("form", { name: "Edit stop" }).getByLabel("Name")).toBeVisible();
});

test("search_WhenStopDraftIsEditedAndSaved_WritesOnceAfterSave", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlanner(page);

  const search = page.getByRole("combobox", { name: "Search place" });
  await search.fill(searchFixture.name);
  await page.getByRole("option", { name: searchFixture.label! }).click();

  const draft = page.getByRole("form", { name: "New stop" });
  await expect(draft).toBeVisible();
  await draft.getByLabel("Name").fill("Florence station");
  await expect.poll(() => plannerHarness.writes.length).toBe(0);
  await draft.getByRole("checkbox", { name: "Connect to previous stop" }).uncheck();
  await draft.getByRole("button", { name: "Save draft" }).click();

  await expect(page.getByRole("form", { name: "Edit stop" })).toBeVisible();
  expect(plannerHarness.writes).toHaveLength(1);
  expect(plannerHarness.writes[0]).toMatchObject({
    method: "POST",
    path: expect.stringMatching(/\/stops$/),
    body: { expectedVersion: 1, stop: { name: "Florence station" } },
  });
  expect(plannerHarness.itinerary.version).toBe(2);
  expect(plannerHarness.itinerary.stops).toHaveLength(5);
});

test("map_WhenStopDraftIsDiscarded_WritesNothing", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlanner(page);

  await page.getByRole("button", { name: "Add stop on map" }).click();
  await page.getByTestId("planner-map").locator("canvas").first().click({ position: { x: 40, y: 250 } });
  const draft = page.getByRole("form", { name: "New stop" });
  await expect(draft).toBeVisible();
  expect(plannerHarness.apiRequests.some((request) => request.path.endsWith("/geo/reverse"))).toBe(true);
  expect(plannerHarness.writes).toHaveLength(0);

  await draft.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("form", { name: "New stop" })).toHaveCount(0);
  expect(plannerHarness.writes).toHaveLength(0);
});

test("map_WhenPlaceDraftIsEditedAndSaved_WritesOnceAfterSave", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlanner(page);

  await page.getByRole("button", { name: "Add place on map" }).click();
  await page.getByTestId("planner-map").locator("canvas").first().click({ position: { x: 40, y: 250 } });
  const draft = page.getByRole("form", { name: "New place" });
  await expect(draft).toBeVisible();
  await draft.getByLabel("Name").fill("Picked museum");
  expect(plannerHarness.writes).toHaveLength(0);

  await draft.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("form", { name: "Edit place" })).toBeVisible();
  expect(plannerHarness.writes).toHaveLength(1);
  expect(plannerHarness.writes[0]).toMatchObject({
    method: "POST",
    path: expect.stringMatching(/\/places$/),
    body: { expectedVersion: 1, place: { name: "Picked museum" } },
  });
  expect(plannerHarness.itinerary.version).toBe(2);
  expect(plannerHarness.itinerary.places).toHaveLength(2);
});

test("connect_WhenEndpointsChangeAndDraftIsSaved_UpdatesPreviewAndWritesOnce", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPlanner(page);
  await waitForPlannerMapPaint(page);

  await page.getByRole("button", { name: "Connect stops" }).click();
  const firstStop = page.getByTestId("stop-marker-1");
  const secondStop = page.getByTestId("stop-marker-2");
  const mapCanvas = page.getByTestId("planner-map").locator("canvas").first();
  const mapBox = await mapCanvas.boundingBox();
  const secondStopBox = await secondStop.boundingBox();
  expect(mapBox).not.toBeNull();
  expect(secondStopBox).not.toBeNull();
  const mapCenter = { x: mapBox!.x + mapBox!.width / 2, y: mapBox!.y + mapBox!.height / 2 };
  const stopCenter = { x: secondStopBox!.x + secondStopBox!.width / 2, y: secondStopBox!.y + secondStopBox!.height / 2 };
  const panDelta = { x: mapCenter.x - stopCenter.x, y: mapCenter.y - stopCenter.y };
  const dragStart = { x: mapBox!.x + mapBox!.width * 0.25, y: mapBox!.y + mapBox!.height * 0.35 };
  const dragEnd = { x: dragStart.x + panDelta.x, y: dragStart.y + panDelta.y };
  expect(dragEnd.x).toBeGreaterThan(mapBox!.x);
  expect(dragEnd.x).toBeLessThan(mapBox!.x + mapBox!.width);
  expect(dragEnd.y).toBeGreaterThan(mapBox!.y);
  expect(dragEnd.y).toBeLessThan(mapBox!.y + mapBox!.height);
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragEnd.x, dragEnd.y, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => {
    const firstBox = await firstStop.boundingBox();
    const secondBox = await secondStop.boundingBox();
    if (!firstBox || !secondBox) return 0;
    return Math.hypot(firstBox.x - secondBox.x, firstBox.y - secondBox.y);
  }).toBeGreaterThan(34);
  await firstStop.click();
  await secondStop.click();
  const draft = page.getByRole("form", { name: "New leg" });
  await expect(draft).toBeVisible();
  await expect(draft.getByText("Home, Warsaw → Warsaw Modlin Airport (WMI)")).toBeVisible();
  const initialPreview = await mapCanvas.screenshot();

  await draft.getByRole("combobox", { name: "From stop" }).click();
  await page.getByRole("option", { name: "Rome Ciampino Airport (CIA)" }).click();
  await draft.getByRole("combobox", { name: "To stop" }).click();
  await page.getByRole("option", { name: "Hotel Roma Centro" }).click();
  await expect(draft.getByText("Rome Ciampino Airport (CIA) → Hotel Roma Centro")).toBeVisible();
  await expect.poll(async () => (await mapCanvas.screenshot()).toString("base64"))
    .not.toBe(initialPreview.toString("base64"));
  expect(plannerHarness.writes).toHaveLength(0);

  await draft.getByRole("button", { name: "Discard" }).click();
  await expect(draft).toHaveCount(0);
  expect(plannerHarness.writes).toHaveLength(0);

  await page.getByRole("button", { name: "Connect stops" }).click();
  await page.getByTestId("stop-marker-3").click();
  await page.getByTestId("stop-marker-4").click();
  const savedDraft = page.getByRole("form", { name: "New leg" });
  await expect(savedDraft).toBeVisible();
  await savedDraft.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("form", { name: "Edit leg" })).toBeVisible();
  expect(plannerHarness.writes).toHaveLength(1);
  expect(plannerHarness.writes[0]).toMatchObject({
    method: "POST",
    path: expect.stringMatching(/\/legs$/),
    body: {
      expectedVersion: 1,
      leg: {
        fromStopId: romeItinerary.stops[2].id,
        toStopId: romeItinerary.stops[3].id,
        mode: "Transfer",
      },
    },
  });
  expect(plannerHarness.itinerary.version).toBe(2);
  expect(plannerHarness.writes).toHaveLength(1);
  expect(plannerHarness.apiRequests.some((request) => request.path.endsWith("/geo/route"))).toBe(false);
});

test("conflict_WhenStopSaveFails_RetainsDraftAndShowsError", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlanner(page);
  plannerHarness.setNextMutationFailure("conflict");

  const search = page.getByRole("combobox", { name: "Search place" });
  await search.fill(searchFixture.name);
  await page.getByRole("option", { name: searchFixture.label! }).click();
  const draft = page.getByRole("form", { name: "New stop" });
  await expect(draft).toBeVisible();
  await draft.getByLabel("Name").fill("Conflict retained stop");
  await draft.getByRole("checkbox", { name: "Connect to previous stop" }).uncheck();
  await draft.getByRole("button", { name: "Save draft" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "changed elsewhere" })).toBeVisible();
  await expect(page.getByRole("form", { name: "New stop" })).toBeVisible();
  await expect(page.getByRole("form", { name: "New stop" }).getByLabel("Name")).toHaveValue("Conflict retained stop");
  expect(plannerHarness.writes).toHaveLength(1);
  expect(plannerHarness.apiRequests.some((request) => request.status === 409)).toBe(true);
  expect(plannerHarness.itinerary.version).toBe(2);
});

test.describe("reader access", () => {
  test.use({ plannerUserId: readerUserId });

  test("reader_WhenBrowsingAndSelectingItinerary_CanReadWithoutMutationControls", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPlanner(page);

    await expect(page.getByRole("combobox", { name: "Search place" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add stop on map" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add place on map" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Connect stops" })).toHaveCount(0);
    await page.getByTestId("timeline-entry-stay-1").click();

    const form = page.getByRole("form", { name: "Edit stop" });
    await expect(form).toBeVisible();
    await expect(form.getByLabel("Name")).toBeDisabled();
    await expect(form.getByRole("button", { name: "Save" })).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Delete" })).toHaveCount(0);
    expect(plannerHarness.writes).toHaveLength(0);
    expect(plannerHarness.apiRequests.some((request) => request.method !== "GET")).toBe(false);
  });
});
