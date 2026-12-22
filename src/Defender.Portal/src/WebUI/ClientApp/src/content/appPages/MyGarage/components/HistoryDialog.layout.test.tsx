import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import ThemeProvider from "src/theme/ThemeProvider";
import "src/localization/i18n";
import LoadingStoreProvider from "../testing/LoadingStoreProvider";

import HistoryDialog from "./HistoryDialog";

describe("HistoryDialog mobile layout", () => {
  test("titleAndActions_WhenOpen_WrapTitleAndMeetTouchTargetSize", () => {
    render(
      <LoadingStoreProvider><ThemeProvider>
        <HistoryDialog open maintenanceItems={[]} onClose={() => undefined} onSubmit={() => undefined} />
      </ThemeProvider></LoadingStoreProvider>,
    );

    const title = screen.getByRole("textbox", { name: /title/i });
    expect(title.tagName).toBe("TEXTAREA");
    for (const label of [/cancel/i, /save/i]) {
      expect(getComputedStyle(screen.getByRole("button", { name: label })).minHeight).toBe("44px");
    }
  });
});
