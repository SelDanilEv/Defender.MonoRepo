import {
  authActionButtonLayout,
  googleLoginButtonLayout,
  loginFormLayout,
  loginInputAutoComplete,
  passwordVisibilityButtonLayout,
  resetPasswordLinkLayout,
} from "./loginFormLayout";

describe("loginFormLayout", () => {
  test("LoginForm_WhenRendered_UsesAccessibleFullWidthControls", () => {
    expect(loginFormLayout.width).toBe("100%");
    expect(googleLoginButtonLayout.width).toBe("100%");
    expect(authActionButtonLayout).toEqual({ minHeight: 44, fontSize: 14, fontWeight: 700 });
    expect(googleLoginButtonLayout.minHeight).toBe(authActionButtonLayout.minHeight);
    expect(googleLoginButtonLayout.fontSize).toBe(authActionButtonLayout.fontSize);
    expect(loginInputAutoComplete).toEqual({
      login: "username",
      password: "current-password",
    });
  });

  test("LoginForm_WhenRendered_UsesCompactAccessiblePasswordControls", () => {
    expect(passwordVisibilityButtonLayout).toMatchObject({
      width: 32,
      height: 32,
    });
    expect(resetPasswordLinkLayout).toMatchObject({
      fontSize: 12,
      minHeight: 32,
    });
    expect(resetPasswordLinkLayout["&:focus-visible"]).toBeDefined();
  });
});
