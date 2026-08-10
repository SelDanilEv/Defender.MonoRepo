import { describe, expect, it, vi } from "vitest";

import APIRequestValidator from "./APIRequestValidator";

describe("APIRequestValidator", () => {
  it("reports empty email as an unqualified localization key", async () => {
    const error = vi.fn();

    await expect(
      APIRequestValidator.ValidateCreateUserRequest({ e: error }, {
        email: "",
        nickname: "nickname",
        password: "password",
      }),
    ).resolves.toBe(false);

    expect(error).toHaveBeenCalledWith("EmptyEmail");
  });
});
