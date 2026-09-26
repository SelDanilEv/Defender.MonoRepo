import { describe, expect, test, vi } from "vitest";

import createViteConfig from "../vite.config";

describe("Portal Vite build configuration", () => {
  test("WhenUsedForDevelopment_PreservesSpaProxyAndPortalOutput", () => {
    const config = createViteConfig({ command: "serve", mode: "development", isSsrBuild: false, isPreview: false });

    expect(config.build?.outDir).toBe("build");
    expect(config.server?.port).toBe(47054);
    const apiProxy = config.server?.proxy?.["/api"];
    expect(typeof apiProxy === "string" ? apiProxy : apiProxy?.target).toBe("http://localhost:47053");
    expect(config.resolve?.alias).toEqual({ src: expect.any(String) });
  });

  test("WhenUsedByAspire_UsesLoopbackHttpAndPortalEndpoint", () => {
    vi.stubEnv("PORT", "47154");
    vi.stubEnv("ASPNETCORE_URLS", "http://127.0.0.1:47153;https://127.0.0.1:47155");
    vi.stubEnv("ASPNETCORE_HTTPS_PORT", "44353");

    try {
      const config = createViteConfig({ command: "serve", mode: "aspire", isSsrBuild: false, isPreview: false });
      const apiProxy = config.server?.proxy?.["/api"];

      expect(config.server?.host).toBe("127.0.0.1");
      expect(config.server?.https).toBeUndefined();
      expect(config.server?.port).toBe(47154);
      expect(typeof apiProxy === "string" ? apiProxy : apiProxy?.target).toBe("http://127.0.0.1:47153");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
