import { render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { HelmetProvider } from "react-helmet-async";

import { NebulaFighterTheme } from "src/theme/schemes/NebulaFighterTheme";

import StatusPageLayout from "./index";

describe("StatusPageLayout", () => {
  test("render_WhenGivenTitleAndContent_ShowsBoth", async () => {
    render(
      <HelmetProvider>
        <ThemeProvider theme={NebulaFighterTheme}>
          <StatusPageLayout title="Status - Test">
            <p>content</p>
          </StatusPageLayout>
        </ThemeProvider>
      </HelmetProvider>,
    );

    expect(screen.getByText("content")).toBeTruthy();
    await waitFor(() => expect(document.title).toBe("Status - Test"));
  });
});
