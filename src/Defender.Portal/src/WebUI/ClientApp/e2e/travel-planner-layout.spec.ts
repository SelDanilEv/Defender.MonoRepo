import { expect, test as base, type Page, type TestInfo } from "@playwright/test";
import {
  AUDIT_VIEWPORTS,
  captureAuditScreenshot,
  captureScrolledScreenshot,
  formatDefects,
  runLayoutAudit,
  type AuditViewport,
} from "./fixtures/layoutAssertions";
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
  plannerHarness: [async ({ context, page, plannerUserId }, use) => {
    const harness = await installPlannerBrowserHarness(context, page, plannerUserId);
    await use(harness);
  }, { auto: true }],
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

const assertDesktopSpaceBalance = async (page: Page) => {
  const header = await page.getByTestId("planner-page-header").boundingBox();
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  const map = await page.getByTestId("planner-map").boundingBox();
  const panels = await page.getByTestId("planner-details-panel").boundingBox();

  expect(header).not.toBeNull();
  expect(title).not.toBeNull();
  expect(map).not.toBeNull();
  expect(panels).not.toBeNull();
  expect(header!.y).toBeGreaterThanOrEqual(64);
  expect(header!.height).toBeGreaterThanOrEqual(88);
  expect(title!.y).toBeGreaterThanOrEqual(header!.y);
  expect(title!.y + title!.height).toBeLessThanOrEqual(header!.y + header!.height);
  expect(map!.height).toBeGreaterThanOrEqual(340);
  expect(panels!.height).toBeGreaterThanOrEqual(200);
};

const readConnectMapLayout = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector("[data-testid='planner-map'] canvas");
  const first = document.querySelector("[data-testid='stop-marker-1']");
  const second = document.querySelector("[data-testid='stop-marker-2']");
  if (!canvas || !first || !second) return null;

  const centerOf = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };
  const canvasRect = canvas.getBoundingClientRect();
  return {
    canvas: { left: canvasRect.left, top: canvasRect.top, right: canvasRect.right, bottom: canvasRect.bottom },
    first: centerOf(first),
    second: centerOf(second),
  };
});

const waitForConnectMapLayoutToSettle = async (page: Page) => {
  let previous: Awaited<ReturnType<typeof readConnectMapLayout>> = null;
  let stableReads = 0;
  await expect.poll(async () => {
    const current = await readConnectMapLayout(page);
    if (!current) {
      previous = null;
      stableReads = 0;
      return false;
    }

    const unchanged = previous && [
      Math.abs(current.first.x - previous.first.x),
      Math.abs(current.first.y - previous.first.y),
      Math.abs(current.second.x - previous.second.x),
      Math.abs(current.second.y - previous.second.y),
    ].every((delta) => delta < 0.5);
    stableReads = unchanged ? stableReads + 1 : 0;
    previous = current;
    return stableReads >= 2;
  }, { timeout: 5000 }).toBe(true);
};

const assertVerticalTimeline = async (page: Page) => {
  const timeline = page.getByTestId("travel-timeline");
  const entries = timeline.locator("[data-testid^='timeline-entry-']");
  const groups = timeline.getByTestId("timeline-day-group");
  await expect(timeline).toBeVisible();
  await expect(page.getByTestId("timeline-rail")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scroll timeline left" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scroll timeline right" })).toHaveCount(0);
  await expect(entries).toHaveCount(15);
  await expect(groups).toHaveCount(5);

  const dateKeys = await groups.evaluateAll((elements) => elements.map((element) => element.getAttribute("data-date-key")));
  expect(dateKeys).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"]);
  const cards = await entries.evaluateAll((elements) => elements.map((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width };
  }));
  expect(cards.length).toBeGreaterThan(1);
  expect(cards[0].width).toBeGreaterThan(220);
  for (let index = 1; index < cards.length; index += 1) {
    expect(Math.abs(cards[index].x - cards[0].x)).toBeLessThan(1);
    expect(Math.abs(cards[index].width - cards[0].width)).toBeLessThan(1);
    expect(cards[index].y).toBeGreaterThan(cards[index - 1].y);
  }

  const dimensions = await timeline.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    overflowX: window.getComputedStyle(element).overflowX,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  expect(dimensions.overflowX).not.toBe("auto");
  expect(dimensions.overflowX).not.toBe("scroll");
};

const assertCombinedStopsAndTotals = async (page: Page) => {
  const details = page.getByTestId("planner-details-panel");
  await expect(details.getByRole("heading", { name: "Stops" })).toBeVisible();
  await expect(details.getByRole("heading", { name: "Trip totals" })).toBeAttached();
  await expect(page.getByRole("tab")).toHaveCount(0);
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
  test("desktop1440x900_WhenLoaded_ShowsFullHeightTimelineBesideMapAboveCombinedStopsAndTotals", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeVisible();
    await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
    await assertCombinedStopsAndTotals(page);

    const map = await page.getByTestId("planner-map-pane").boundingBox();
    const panels = await page.getByTestId("planner-details-panel").boundingBox();
    expect(map).not.toBeNull();
    expect(panels).not.toBeNull();
    expect(map!.y).toBeLessThan(panels!.y);
    const timelinePanel = await page.getByTestId("planner-timeline-panel").boundingBox();
    expect(timelinePanel).not.toBeNull();
    expect(timelinePanel!.x).toBeLessThan(map!.x);
    expect(timelinePanel!.height).toBeGreaterThan(map!.height + panels!.height);
    await assertDesktopSpaceBalance(page);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "desktop-1440x900");
    await assertVerticalTimeline(page);

    const overflow = await horizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });

  test("mobile375x812_WhenLoaded_ShowsMapAboveTimelineWithoutPageOverflow", async ({ page, plannerHarness }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeVisible();
    await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
    await assertCombinedStopsAndTotals(page);

    const map = await page.getByTestId("planner-map-pane").boundingBox();
    const timeline = await page.getByTestId("planner-timeline-panel").boundingBox();
    expect(map).not.toBeNull();
    expect(timeline).not.toBeNull();
    expect(map!.y).toBeLessThan(timeline!.y);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "mobile-375x812");
    await assertVerticalTimeline(page);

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
    const timeline = await page.getByTestId("planner-timeline-panel").boundingBox();
    expect(map).not.toBeNull();
    expect(timeline).not.toBeNull();
    expect(map!.y).toBeLessThan(timeline!.y);
    await waitForPlannerMapPaint(page);
    await capturePlannerScreenshot(page, plannerHarness, "landscape-812x375");
    await assertVerticalTimeline(page);

    const overflow = await horizontalOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});

test("unplannedTimeToggle_WhenRendered_CentersThumbTrackAndLabel", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openPlanner(page);

  const toggle = page.getByRole("switch", { name: "Unplanned time" });
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();

  const centers = await toggle.evaluate((input) => {
    const switchRoot = input.closest(".MuiSwitch-root");
    const labelRoot = input.closest(".MuiFormControlLabel-root");
    const centerY = (element: Element) => {
      const bounds = element.getBoundingClientRect();
      return bounds.y + bounds.height / 2;
    };
    const track = switchRoot?.querySelector(".MuiSwitch-track");
    const thumb = switchRoot?.querySelector(".MuiSwitch-thumb");
    const label = labelRoot?.lastElementChild;

    if (!track || !thumb || !label) return null;
    return { track: centerY(track), thumb: centerY(thumb), label: centerY(label) };
  });

  expect(centers).not.toBeNull();
  expect(Math.abs(centers!.thumb - centers!.track)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(centers!.label - centers!.track)).toBeLessThanOrEqual(0.5);
  await capturePlannerScreenshot(page, plannerHarness, "unplanned-time-toggle-alignment");
});

test("timelineCard_WhenActivatedByEnterAndSpace_FocusesMapWithReducedMotion", async ({ page, plannerHarness }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openPlanner(page);

  await expect.poll(() => plannerHarness.mapStyleMockCount).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  const stayCard = page.getByTestId("timeline-entry-stay-1");
  const detailsToggle = stayCard.getByRole("button", { name: /details/i });
  await detailsToggle.press("Enter");
  await expect(detailsToggle).toHaveAttribute("aria-expanded", "true");
  await detailsToggle.press("Space");
  await expect(detailsToggle).toHaveAttribute("aria-expanded", "false");
  const stayButton = stayCard.getByRole("button", { name: /Select stay at Warsaw Modlin Airport \(WMI\).*06:00.*2 h 30 min/ });
  await stayButton.press("Enter");
  await expect(page.getByTestId("stop-marker-2")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("form", { name: "Edit stop" })).toHaveCount(0);
  await stayButton.press("Enter");
  const editorDrawer = page.getByTestId("editor-drawer");
  await expect(editorDrawer).toHaveClass(/MuiDrawer-anchorRight/);
  await expect(page.getByRole("form", { name: "Edit stop" }).getByLabel("Name")).toBeVisible();

  const ciampinoButton = page.getByTestId("timeline-entry-stay-3").getByRole("button", { name: /Select stay at Rome Ciampino Airport \(CIA\).*10:55.*0 h 35 min/ });
  await ciampinoButton.press("Space");
  await expect(page.getByTestId("stop-marker-3")).toHaveAttribute("aria-pressed", "true");
  await ciampinoButton.press("Space");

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

test("connect_WhenEndpointsChangeByPointerAndKeyboard_UpdatesPreviewAndWritesOnce", async ({ page, plannerHarness }) => {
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
  await waitForConnectMapLayoutToSettle(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  for (let zoomStep = 0; zoomStep < 4; zoomStep += 1) {
    const layout = await readConnectMapLayout(page);
    expect(layout).not.toBeNull();
    if (Math.hypot(layout!.first.x - layout!.second.x, layout!.first.y - layout!.second.y) > 34) break;
    await zoomIn.click();
    await waitForConnectMapLayoutToSettle(page);
  }
  const finalLayout = await readConnectMapLayout(page);
  expect(finalLayout).not.toBeNull();
  expect(Math.hypot(finalLayout!.first.x - finalLayout!.second.x, finalLayout!.first.y - finalLayout!.second.y)).toBeGreaterThan(34);
  for (const markerCenter of [finalLayout!.first, finalLayout!.second]) {
    expect(markerCenter.x).toBeGreaterThanOrEqual(finalLayout!.canvas.left);
    expect(markerCenter.x).toBeLessThanOrEqual(finalLayout!.canvas.right);
    expect(markerCenter.y).toBeGreaterThanOrEqual(finalLayout!.canvas.top);
    expect(markerCenter.y).toBeLessThanOrEqual(finalLayout!.canvas.bottom);
  }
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
  const fourthStop = page.getByTestId("stop-marker-4");
  await fourthStop.focus();
  await fourthStop.press("Enter");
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
    const stayButton = page.getByTestId("timeline-entry-stay-1").getByRole("button", { name: /Select stay at Warsaw Modlin Airport/ });
    await stayButton.click();
    await stayButton.click();

    const form = page.getByRole("form", { name: "Edit stop" });
    await expect(form).toBeVisible();
    await expect(form.getByLabel("Name")).toBeDisabled();
    await expect(form.getByRole("button", { name: "Save" })).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Delete" })).toHaveCount(0);
    expect(plannerHarness.writes).toHaveLength(0);
    expect(plannerHarness.apiRequests.some((request) => request.method !== "GET")).toBe(false);
  });
});

const PLANNER_PAGE_SCOPE = "[data-testid='travel-planner-page']";
const FLYOUT_SCOPE = "[data-testid='editor-drawer'] .MuiDrawer-paper";
const TOOLTIP_SCOPE = ".MuiTooltip-popper";

const auditPlannerState = async (page: Page, viewport: AuditViewport, state: string, scope: string, scrollContainer?: string) => {
  const identity = { page: "travel-planner", state, viewport };
  await captureAuditScreenshot(page, identity);
  const report = await runLayoutAudit(page, identity, { scope, checkTouchTargets: viewport.isMobile });
  if (scrollContainer) await captureScrolledScreenshot(page, identity, scrollContainer);
  expect(formatDefects(report.defects)).toEqual([]);
};

for (const viewport of AUDIT_VIEWPORTS) {
  test.describe(`travel planner geometry audit ${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.hasTouch });

    test("mapView_WhenLoaded_HasNoTouchingElementsOrOverflow", async ({ page }) => {
      await openPlanner(page);
      await waitForPlannerMapPaint(page);
      await expect(page.locator(".maplibregl-ctrl-geolocate")).toBeVisible();
      await expect(page.locator(".maplibregl-ctrl-group").first()).toBeVisible();
      await auditPlannerState(page, viewport, "map-view", PLANNER_PAGE_SCOPE);
    });

    test("flyout_WhenTimelineEntryClickedTwice_HasNoTouchingElementsOrOverflow", async ({ page }) => {
      await openPlanner(page);
      const entryButton = page.getByTestId("timeline-entry-stay-1").getByRole("button", { name: /Select stay at Warsaw Modlin Airport/ });
      await entryButton.click();
      await entryButton.click();
      await expect(page.getByRole("form", { name: "Edit stop" })).toBeVisible();
      await page.waitForTimeout(400);
      await auditPlannerState(page, viewport, "flyout-stop", FLYOUT_SCOPE, FLYOUT_SCOPE);
    });

    test("flyout_WhenLegChipSelected_HasNoTouchingElementsOrOverflow", async ({ page }) => {
      await openPlanner(page);
      await page.getByTestId("stop-row-1").locator("xpath=..").getByRole("button", { name: /Car/ }).click();
      await expect(page.getByRole("form", { name: "Edit leg" })).toBeVisible();
      await page.waitForTimeout(400);
      await auditPlannerState(page, viewport, "flyout-leg", FLYOUT_SCOPE, FLYOUT_SCOPE);
    });

    test("warningsTooltip_WhenIndicatorHovered_ShowsTooltipInsideViewport", async ({ page }) => {
      await openPlanner(page);
      const indicator = page.getByTestId("planner-details-panel").getByTestId("warning-indicator").first();
      await indicator.scrollIntoViewIfNeeded();
      await indicator.hover();
      await expect(page.getByRole("tooltip")).toBeVisible();
      await auditPlannerState(page, viewport, "warnings-tooltip", TOOLTIP_SCOPE);
      await runLayoutAudit(page, { page: "travel-planner", state: "warnings-page", viewport }, { scope: PLANNER_PAGE_SCOPE, checkTouchTargets: viewport.isMobile });
    });
  });
}
