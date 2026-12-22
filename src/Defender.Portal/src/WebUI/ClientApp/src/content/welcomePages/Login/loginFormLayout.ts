export const loginFormLayout = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  gap: 2,
};

export const authActionButtonLayout = {
  minHeight: 44,
  fontSize: 14,
  fontWeight: 700,
};

export const googleLoginButtonLayout = {
  ...authActionButtonLayout,
  width: "100%",
  justifyContent: "center",
  gap: 1.5,
  textTransform: "none",
  backgroundColor: (theme: Theme) => theme.auth.google.background,
  borderColor: (theme: Theme) => theme.auth.google.border,
  color: (theme: Theme) => theme.auth.google.text,
  "&:hover": {
    backgroundColor: (theme: Theme) => theme.auth.google.hoverBackground,
    borderColor: (theme: Theme) => theme.auth.google.hoverBorder,
  },
};

export const loginInputAutoComplete = {
  login: "username",
  password: "current-password",
};

export const passwordVisibilityButtonLayout = {
  width: 32,
  height: 32,
};

export const resetPasswordLinkLayout = {
  ml: "auto",
  mt: 0.5,
  minHeight: 32,
  px: 0.5,
  fontSize: 12,
  display: "inline-flex",
  alignItems: "center",
  "&:focus-visible": {
    outline: "2px solid",
    outlineColor: "primary.main",
    outlineOffset: 2,
  },
};
import { Theme } from "@mui/material";
