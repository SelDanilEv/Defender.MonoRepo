import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Page } from "@playwright/test";

export const LAYOUT_AUDIT_DIRECTORY = resolve(process.env.LAYOUT_AUDIT_DIR ?? join(process.cwd(), "output", "playwright", "layout-audit"));

export interface AuditViewport {
  name: "mobile" | "tablet" | "desktop";
  width: number;
  height: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export const AUDIT_VIEWPORTS: AuditViewport[] = [
  { name: "mobile", width: 375, height: 812, isMobile: true, hasTouch: true },
  { name: "tablet", width: 768, height: 1024, isMobile: false, hasTouch: false },
  { name: "desktop", width: 1440, height: 900, isMobile: false, hasTouch: false },
];

export const LAYOUT_RULES = {
  minGapPx: 4,
  subpixelTolerancePx: 0.5,
  minTouchTargetPx: 40,
  clipTolerancePx: 1,
} as const;

const INTERACTIVE_SELECTORS = [
  "button",
  "a[href]",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "[role=button]",
  "[role=tab]",
  "[role=combobox]",
  "[role=checkbox]",
  "[role=switch]",
];

const TEXT_BEARING_SELECTORS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "label", "legend", "li", ".MuiTypography-root"];

// Vertically stacked text lines may touch because leading lives inside each line box, but must never overlap.
export const PURE_TEXT_LINE_SELECTORS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "legend", ".MuiTypography-root:not(button):not(a)"];

const CONTAINER_SELECTORS = [
  ".MuiChip-root",
  ".MuiPaper-root",
  ".MuiCard-root",
  ".MuiToolbar-root",
  "[data-testid^='timeline-entry-']",
  ".maplibregl-ctrl-group",
  ".maplibregl-ctrl-geolocate",
];

const COMPOSITE_WIDGET_SELECTORS = [
  ".MuiInputBase-root",
  ".MuiToggleButtonGroup-root",
  ".MuiButtonGroup-root",
  ".MuiTabs-root",
  ".maplibregl-ctrl-group",
  ".MuiCheckbox-root",
  ".MuiSwitch-root",
];

export const EXCLUDED_FROM_PAIR_CHECKS: ReadonlyArray<{ selector: string; reason: string }> = [
  { selector: ".maplibregl-marker, .maplibregl-marker *", reason: "map markers sit on geographic coordinates and may overlap by design" },
  { selector: "canvas", reason: "map canvas is a raster surface, not a layout element" },
  { selector: ".MuiFormLabel-root, .MuiInputLabel-root", reason: "floating field labels are drawn over their own input by design" },
  { selector: "[role=tooltip], .MuiTooltip-popper", reason: "tooltips are overlays audited in isolation, not in page flow" },
  { selector: ".MuiBackdrop-root", reason: "backdrops intentionally cover the page" },
  { selector: ".MuiTabs-indicator, .MuiTouchRipple-root", reason: "decorative overlays inside their parent control" },
];

export type LayoutDefectKind = "overlap" | "tight-gap" | "clipped-text" | "outside-viewport" | "touch-target" | "horizontal-scroll";

export interface DefectRect { x: number; y: number; width: number; height: number }

export interface LayoutDefect {
  kind: LayoutDefectKind;
  first: string;
  second?: string;
  firstRect?: DefectRect;
  secondRect?: DefectRect;
  gapPx?: number;
  detail?: string;
}

export interface LayoutAuditOptions {
  scope: string;
  checkTouchTargets: boolean;
  checkPairs?: boolean;
}

interface AuditRules {
  rules: typeof LAYOUT_RULES;
  scope: string;
  checkTouchTargets: boolean;
  checkPairs: boolean;
  candidateSelector: string;
  compositeSelector: string;
  excludedSelector: string;
  touchSelector: string;
  textLineSelector: string;
}

const auditInPage = (config: AuditRules): LayoutDefect[] => {
  const { rules } = config;
  const defects: LayoutDefect[] = [];
  const roots = Array.from(document.querySelectorAll(config.scope));
  if (roots.length === 0) {
    return [{ kind: "outside-viewport", first: config.scope, detail: "audit scope matched no element" }];
  }

  const describe = (element: Element) => {
    const htmlElement = element as HTMLElement;
    const identity = element.getAttribute("data-testid")
      ?? element.getAttribute("aria-label")
      ?? (htmlElement.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    const muiClass = Array.from(element.classList).find((name) => name.startsWith("Mui") || name.startsWith("maplibregl")) ?? "";
    return element.tagName.toLowerCase() + (muiClass ? "." + muiClass : "") + (identity ? "[" + identity + "]" : "");
  };
  const toRect = (rect: DOMRect): DefectRect => ({ x: Math.round(rect.x * 10) / 10, y: Math.round(rect.y * 10) / 10, width: Math.round(rect.width * 10) / 10, height: Math.round(rect.height * 10) / 10 });
  const isRendered = (element: Element) => {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    for (let node: Element | null = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  const isExcluded = (element: Element) => element.matches(config.excludedSelector) || element.closest(config.excludedSelector) !== null;
  const ownText = (element: Element) => Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim().length > 0);

  interface ClipEntry { node: Element; box: DOMRect; clipsX: boolean; clipsY: boolean; scrolls: boolean }
  const isClipping = (value: string) => value === "hidden" || value === "clip";
  const isScrolling = (value: string) => value === "auto" || value === "scroll";
  const clipChain = (element: Element): ClipEntry[] => {
    const chain: ClipEntry[] = [];
    let mode = getComputedStyle(element).position;
    for (let node = element.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      if (mode === "fixed") break;
      const style = getComputedStyle(node);
      if (mode === "absolute" && style.position === "static") continue;
      mode = style.position;
      const clipsX = isClipping(style.overflowX) || isScrolling(style.overflowX);
      const clipsY = isClipping(style.overflowY) || isScrolling(style.overflowY);
      if (!clipsX && !clipsY) continue;
      chain.push({ node, box: node.getBoundingClientRect(), clipsX, clipsY, scrolls: isScrolling(style.overflowX) || isScrolling(style.overflowY) });
    }
    return chain;
  };

  const clipRect = (rect: DOMRect, chain: ClipEntry[]) => {
    let { left, top, right, bottom } = rect;
    for (const entry of chain) {
      if (entry.clipsX) { left = Math.max(left, entry.box.left); right = Math.min(right, entry.box.right); }
      if (entry.clipsY) { top = Math.max(top, entry.box.top); bottom = Math.min(bottom, entry.box.bottom); }
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };

  // Pairs inside one scroll container are compared in that container coordinate space, so its scrollport and outer clips do not apply to them.
  const chainForPair = (own: ClipEntry[], other: ClipEntry[]) => {
    const sharedScrollerIndex = own.findIndex((entry) => entry.scrolls && other.some((candidate) => candidate.node === entry.node));
    return sharedScrollerIndex < 0 ? own : own.slice(0, sharedScrollerIndex);
  };

  const insideScope = (element: Element) => roots.some((root) => root === element || root.contains(element));
  const unique = (elements: Element[]) => Array.from(new Set(elements));
  const candidates = unique(Array.from(document.querySelectorAll(config.candidateSelector)))
    .filter(insideScope)
    .filter((element) => !isExcluded(element))
    .filter((element) => !(element.parentElement?.closest(config.compositeSelector)))
    .filter(isRendered);

  const measured = candidates.map((element) => ({ element, rect: element.getBoundingClientRect(), chain: clipChain(element) }));

  if (config.checkPairs) {
    for (let firstIndex = 0; firstIndex < measured.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < measured.length; secondIndex += 1) {
        const first = measured[firstIndex];
        const second = measured[secondIndex];
        if (first.element.contains(second.element) || second.element.contains(first.element)) continue;
        const rawHorizontalGap = Math.max(first.rect.left - second.rect.right, second.rect.left - first.rect.right);
        const rawVerticalGap = Math.max(first.rect.top - second.rect.bottom, second.rect.top - first.rect.bottom);
        if (Math.max(rawHorizontalGap, rawVerticalGap) >= rules.minGapPx - rules.subpixelTolerancePx) continue;
        const firstRect = clipRect(first.rect, chainForPair(first.chain, second.chain));
        const secondRect = clipRect(second.rect, chainForPair(second.chain, first.chain));
        if (firstRect.width < 1 || firstRect.height < 1 || secondRect.width < 1 || secondRect.height < 1) continue;
        const horizontalGap = Math.max(firstRect.left - secondRect.right, secondRect.left - firstRect.right);
        const verticalGap = Math.max(firstRect.top - secondRect.bottom, secondRect.top - firstRect.bottom);
        const gap = Math.max(horizontalGap, verticalGap);
        if (gap >= rules.minGapPx - rules.subpixelTolerancePx) continue;
        const bothTextLines = first.element.matches(config.textLineSelector) && second.element.matches(config.textLineSelector);
        if (bothTextLines && horizontalGap < 0 && verticalGap >= -rules.subpixelTolerancePx) continue;
        // Inline siblings in one paragraph wrap across lines, so their bounding boxes intersect by design.
        const sameInlineFlow = first.element.parentElement === second.element.parentElement
          && getComputedStyle(first.element).display === "inline" && getComputedStyle(second.element).display === "inline";
        if (sameInlineFlow) continue;
        defects.push({
          kind: gap < 0 ? "overlap" : "tight-gap",
          first: describe(first.element),
          second: describe(second.element),
          firstRect: toRect(first.element.getBoundingClientRect()),
          secondRect: toRect(second.element.getBoundingClientRect()),
          gapPx: Math.round(gap * 10) / 10,
        });
      }
    }
  }

  for (const { element, rect, chain } of measured) {
    const visible = clipRect(rect, chain);
    if (visible.width < 1 || visible.height < 1) continue;
    if (visible.left < -rules.clipTolerancePx || visible.right > window.innerWidth + rules.clipTolerancePx) {
      defects.push({ kind: "outside-viewport", first: describe(element), firstRect: toRect(rect), detail: "viewport width " + window.innerWidth });
    }
  }

  const textElements = unique([...candidates, ...Array.from(document.querySelectorAll("*")).filter((element) => insideScope(element) && !isExcluded(element) && ownText(element) && isRendered(element))]);
  for (const element of textElements) {
    const style = getComputedStyle(element);
    const ellipsisIntended = style.textOverflow === "ellipsis";
    const lineClamped = style.getPropertyValue("-webkit-line-clamp") !== "none" && style.getPropertyValue("-webkit-line-clamp") !== "";
    if (isClipping(style.overflowX) && !ellipsisIntended && element.scrollWidth > element.clientWidth + rules.clipTolerancePx) {
      defects.push({ kind: "clipped-text", first: describe(element), detail: "scrollWidth " + element.scrollWidth + " > clientWidth " + element.clientWidth });
    }
    if (isClipping(style.overflowY) && !lineClamped && element.scrollHeight > element.clientHeight + rules.clipTolerancePx) {
      defects.push({ kind: "clipped-text", first: describe(element), detail: "scrollHeight " + element.scrollHeight + " > clientHeight " + element.clientHeight });
    }
    if (!ownText(element)) continue;
    const own = element.getBoundingClientRect();
    let reachableByScrollX = false;
    let reachableByScrollY = false;
    for (const entry of clipChain(element)) {
      const ancestorStyle = getComputedStyle(entry.node);
      reachableByScrollX = reachableByScrollX || isScrolling(ancestorStyle.overflowX);
      reachableByScrollY = reachableByScrollY || isScrolling(ancestorStyle.overflowY);
      const truncationIntended = ancestorStyle.textOverflow === "ellipsis" || (ancestorStyle.getPropertyValue("-webkit-line-clamp") !== "none" && ancestorStyle.getPropertyValue("-webkit-line-clamp") !== "");
      if (truncationIntended) continue;
      const cutX = isClipping(ancestorStyle.overflowX) && !reachableByScrollX && (own.right > entry.box.right + rules.clipTolerancePx || own.left < entry.box.left - rules.clipTolerancePx);
      const cutY = isClipping(ancestorStyle.overflowY) && !reachableByScrollY && (own.bottom > entry.box.bottom + rules.clipTolerancePx || own.top < entry.box.top - rules.clipTolerancePx);
      if (cutX || cutY) {
        defects.push({ kind: "clipped-text", first: describe(element), second: describe(entry.node), firstRect: toRect(own), secondRect: toRect(entry.box), detail: "text box extends past an overflow-hidden ancestor" });
        break;
      }
    }
  }

  if (config.checkTouchTargets) {
    const targets = unique(Array.from(document.querySelectorAll(config.touchSelector))).filter(insideScope).filter((element) => !element.closest(".MuiTooltip-popper")).filter(isRendered);
    for (const element of targets) {
      const rect = element.getBoundingClientRect();
      if (rect.width < rules.minTouchTargetPx - rules.subpixelTolerancePx || rect.height < rules.minTouchTargetPx - rules.subpixelTolerancePx) {
        defects.push({ kind: "touch-target", first: describe(element), firstRect: toRect(rect), detail: Math.round(rect.width) + "x" + Math.round(rect.height) + " below " + rules.minTouchTargetPx });
      }
    }
  }

  return defects;
};

export const auditLayout = (page: Page, options: LayoutAuditOptions): Promise<LayoutDefect[]> => page.evaluate(auditInPage, {
  rules: LAYOUT_RULES,
  scope: options.scope,
  checkTouchTargets: options.checkTouchTargets,
  checkPairs: options.checkPairs ?? true,
  candidateSelector: [...INTERACTIVE_SELECTORS, ...TEXT_BEARING_SELECTORS, ...CONTAINER_SELECTORS, ...COMPOSITE_WIDGET_SELECTORS].join(","),
  compositeSelector: COMPOSITE_WIDGET_SELECTORS.join(","),
  excludedSelector: EXCLUDED_FROM_PAIR_CHECKS.map((entry) => entry.selector).join(","),
  touchSelector: "button, [role=button], [role=tab]",
  textLineSelector: PURE_TEXT_LINE_SELECTORS.join(","),
});

export const readHorizontalScroll = (page: Page) => page.evaluate(() => ({
  scrollWidth: document.scrollingElement?.scrollWidth ?? 0,
  innerWidth: window.innerWidth,
}));

export const findHorizontalOverflowOffenders = (page: Page) => page.evaluate(() => {
  const limit = window.innerWidth + 1;
  return Array.from(document.querySelectorAll("body *"))
    .filter((element) => element.getBoundingClientRect().right > limit && getComputedStyle(element).position !== "fixed")
    .slice(0, 8)
    .map((element) => element.tagName.toLowerCase() + "." + Array.from(element.classList).slice(0, 2).join(".") + " right=" + Math.round(element.getBoundingClientRect().right));
});

export interface LayoutAuditReport {
  page: string;
  state: string;
  viewport: AuditViewport["name"];
  horizontalScroll: { scrollWidth: number; innerWidth: number };
  defects: LayoutDefect[];
}

export const runLayoutAudit = async (
  page: Page,
  identity: { page: string; state: string; viewport: AuditViewport },
  options: LayoutAuditOptions,
): Promise<LayoutAuditReport> => {
  const defects = await auditLayout(page, options);
  const horizontalScroll = await readHorizontalScroll(page);
  if (horizontalScroll.scrollWidth > horizontalScroll.innerWidth) {
    const offenders = await findHorizontalOverflowOffenders(page);
    defects.push({ kind: "horizontal-scroll", first: "document", detail: "scrollWidth " + horizontalScroll.scrollWidth + " > innerWidth " + horizontalScroll.innerWidth + "; offenders: " + offenders.join(" | ") });
  }
  const report: LayoutAuditReport = { page: identity.page, state: identity.state, viewport: identity.viewport.name, horizontalScroll, defects };
  const resultsDirectory = join(LAYOUT_AUDIT_DIRECTORY, "results");
  await mkdir(resultsDirectory, { recursive: true });
  await writeFile(join(resultsDirectory, [identity.page, identity.state, identity.viewport.name].join("--") + ".json"), JSON.stringify(report, null, 2), "utf8");
  return report;
};

export const formatDefects = (defects: LayoutDefect[]) => defects.map((defect) => {
  const pair = defect.second ? " <-> " + defect.second : "";
  const gap = defect.gapPx === undefined ? "" : " gap=" + defect.gapPx;
  return defect.kind + ": " + defect.first + pair + gap + (defect.detail ? " (" + defect.detail + ")" : "");
});

export const captureAuditScreenshot = async (
  page: Page,
  identity: { page: string; state: string; viewport: AuditViewport },
) => {
  const directory = join(LAYOUT_AUDIT_DIRECTORY, "screenshots");
  await mkdir(directory, { recursive: true });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const path = join(directory, [identity.page, identity.state, identity.viewport.name].join("--") + ".png");
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
  return path;
};

export const captureScrolledScreenshot = async (
  page: Page,
  identity: { page: string; state: string; viewport: AuditViewport },
  scrollContainerSelector: string,
) => {
  const scrolled = await page.evaluate((selector) => {
    const container = document.querySelector(selector);
    if (!container || container.scrollHeight <= container.clientHeight + 1) return false;
    container.scrollTop = container.scrollHeight;
    return true;
  }, scrollContainerSelector);
  if (!scrolled) return null;
  return captureAuditScreenshot(page, { ...identity, state: identity.state + "-scrolled" });
};
