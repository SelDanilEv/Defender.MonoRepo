import { expect, test as base, type Page } from "@playwright/test";
import {
  AUDIT_VIEWPORTS,
  captureAuditScreenshot,
  captureScrolledScreenshot,
  formatDefects,
  runLayoutAudit,
  type AuditViewport,
} from "./fixtures/layoutAssertions";
import {
  calendarEventTitle,
  CALENDAR_PATH,
  installCalendarBrowserHarness,
  type CalendarBrowserHarness,
} from "./fixtures/travelCalendarBrowser";

const test = base.extend<{ calendarHarness: CalendarBrowserHarness }>({
  calendarHarness: [async ({ context, page }, use) => {
    await use(await installCalendarBrowserHarness(context, page));
  }, { auto: true }],
});

const PAGE_SCOPE = "[data-testid='travel-calendar-page']";
const DRAWER_SCOPE = ".MuiDrawer-paper";
const INVITATION_SCOPE = "[data-testid='invitation-panel']";

const openCalendar = async (page: Page) => {
  await page.goto(CALENDAR_PATH);
  await expect(page.getByTestId("travel-calendar-page")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-testid='travel-calendar-page'] h2").first()).toBeVisible();
};

const auditState = async (page: Page, viewport: AuditViewport, state: string, scope: string, scrollContainer?: string) => {
  const identity = { page: "travel-calendar", state, viewport };
  await captureAuditScreenshot(page, identity);
  const report = await runLayoutAudit(page, identity, { scope, checkTouchTargets: viewport.isMobile });
  if (scrollContainer) await captureScrolledScreenshot(page, identity, scrollContainer);
  expect(formatDefects(report.defects)).toEqual([]);
};

for (const viewport of AUDIT_VIEWPORTS) {
  test.describe(`travel calendar layout ${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.hasTouch });

    test.afterEach(({ calendarHarness }) => {
      expect(calendarHarness.pageErrors).toEqual([]);
      expect(calendarHarness.blockedExternalRequests).toEqual([]);
      expect(calendarHarness.apiRequests.filter((request) => request.status !== 200)).toEqual([]);
    });

    test("monthView_WhenLoaded_HasNoTouchingElementsOrOverflow", async ({ page }) => {
      await openCalendar(page);
      await auditState(page, viewport, "month-view", PAGE_SCOPE);
    });

    test("invitationPanel_WhenReceivedAndSentTabsShown_HasNoTouchingElementsOrOverflow", async ({ page }) => {
      await openCalendar(page);
      const panel = page.getByTestId("invitation-panel");
      await panel.scrollIntoViewIfNeeded();
      await expect(panel.getByRole("tab", { name: /received/i })).toBeVisible();
      await auditState(page, viewport, "invitation-panel-received", INVITATION_SCOPE);

      await panel.getByRole("tab", { name: /sent/i }).click();
      await expect(panel.getByRole("list").first()).toBeVisible();
      await auditState(page, viewport, "invitation-panel-sent", INVITATION_SCOPE);
    });

    test("eventDrawer_WhenOwnerOpensOvernightTrip_HasNoTouchingElementsOrOverflow", async ({ page, calendarHarness }) => {
      await openCalendar(page);
      await page.getByRole("button", { name: new RegExp(calendarEventTitle(1, calendarHarness.calendar).slice(0, 20)) }).first().click();
      await expect(page.locator(DRAWER_SCOPE)).toBeVisible();
      await expect(page.locator(DRAWER_SCOPE).getByRole("heading", { level: 2 })).toBeVisible();
      await page.waitForTimeout(400);
      await auditState(page, viewport, "event-drawer-owner", DRAWER_SCOPE, DRAWER_SCOPE);
    });

    test("eventDrawer_WhenInviteeOpensPendingInvitation_HasNoTouchingElementsOrOverflow", async ({ page, calendarHarness }) => {
      await openCalendar(page);
      await page.getByRole("button", { name: new RegExp(calendarEventTitle(5, calendarHarness.calendar).slice(0, 20)) }).first().click();
      await expect(page.locator(DRAWER_SCOPE).getByRole("button", { name: "Accept" })).toBeVisible();
      await page.waitForTimeout(400);
      await auditState(page, viewport, "event-drawer-invitee", DRAWER_SCOPE, DRAWER_SCOPE);
    });
  });
}
