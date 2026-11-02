import { expect, test, type Page, type Route } from "@playwright/test";

import { MAP_VISIBILITY_STORAGE_KEY } from "../src/content/appPages/TravelPlanner/hooks/useMapVisibility";
import { romeItinerary, ROME_EVENT_ID } from "./fixtures/romeTrip";

const session = {
  isAuthenticated: true,
  language: "en",
  token: "",
  user: {
    id: "user-1",
    nickname: "Test user",
    email: "test@example.com",
    roles: ["User"],
    isEmailVerified: true,
    isPhoneVerified: false,
    createdDate: new Date(0).toISOString(),
  },
};

const fulfillJson = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

const openPlanner = async (page: Page) => {
  await page.addInitScript((sessionValue) => {
    localStorage.setItem("defender_apps:state", JSON.stringify(sessionValue));
  }, session);
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const pathname = new URL(route.request().url()).pathname.toLowerCase();
    if (pathname.endsWith("/authorization/check")) return fulfillJson(route, session);
    if (pathname.includes("/travelcalendar/") && !pathname.includes("/geo/")) return fulfillJson(route, romeItinerary);
    return fulfillJson(route, []);
  });
  await page.goto(`/travel-calendar/${ROME_EVENT_ID}/planner`);
  await expect(page.getByTestId("travel-planner-page")).toBeVisible();
};

const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    scrollHeight: document.scrollingElement?.scrollHeight ?? 0,
    innerHeight: window.innerHeight,
    scrollWidth: document.scrollingElement?.scrollWidth ?? 0,
    innerWidth: window.innerWidth,
  }));

test.describe("travel planner layout", () => {
  test("desktop_WhenMapShownOrHidden_FitsOneScreenWithoutPageScroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Hide map" })).toBeVisible();
    const withMap = await pageOverflow(page);
    expect(withMap.scrollHeight).toBeLessThanOrEqual(withMap.innerHeight);

    await page.getByRole("button", { name: "Hide map" }).click();
    await expect(page.getByTestId("planner-map-pane")).toBeHidden();
    await expect(page.getByTestId("planner-column-timeline")).toBeVisible();
    const withoutMap = await pageOverflow(page);
    expect(withoutMap.scrollHeight).toBeLessThanOrEqual(withoutMap.innerHeight);
  });

  test("desktop_WhenMapToggled_RemembersChoiceAfterReload", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPlanner(page);

    await page.getByRole("button", { name: "Hide map" }).click();
    expect(await page.evaluate((key) => localStorage.getItem(key), MAP_VISIBILITY_STORAGE_KEY)).toBe("false");
    await page.reload();

    await expect(page.getByRole("button", { name: "Show map" })).toBeVisible();
    await expect(page.getByTestId("planner-map-pane")).toBeHidden();
  });

  test("mobile_WhenOpened_StartsWithMapHiddenAndHasNoHorizontalOverflow", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openPlanner(page);

    await expect(page.getByRole("button", { name: "Show map" })).toBeVisible();
    const overflow = await pageOverflow(page);
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});
