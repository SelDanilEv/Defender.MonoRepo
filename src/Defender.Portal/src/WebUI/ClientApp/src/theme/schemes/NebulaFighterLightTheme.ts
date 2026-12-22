import { alpha, createTheme, darken } from "@mui/material";

import {
  alphaScale,
  colorScale,
  createComponents,
  NebulaFighterTheme,
} from "./NebulaFighterTheme";

const primary = "#6B5ACA";
const textPrimary = "#1A2440";
const textSecondary = "#66708F";
const success = "#2EAF6B";
const warning = "#E8A93E";
const error = "#E2557A";
const info = "#3E9AF6";
const backgroundDefault = "#F4F5FF";
const backgroundPaper = "#FFFFFF";
const headerBackground = "#F8F8FF";
const sidebarBackground = "#EEF0FF";

const colorTokens = {
  ...NebulaFighterTheme.colors,
  shadows: {
    ...NebulaFighterTheme.colors.shadows,
    header: `0px 2px 8px -3px ${alpha(textPrimary, 0.2)}, 0px 5px 22px -4px ${alpha(textPrimary, 0.1)}`,
    pageTitle: `0px 2px 4px -3px ${alpha(textPrimary, 0.1)}, 0px 5px 12px -4px ${alpha(textPrimary, 0.05)}`,
  },
  secondary: colorScale(textSecondary),
  primary: colorScale(primary, 0.25),
  success: colorScale(success),
  warning: colorScale(warning),
  error: colorScale(error),
  info: colorScale(info),
  alpha: {
    white: alphaScale(backgroundPaper),
    trueWhite: NebulaFighterTheme.colors.alpha.trueWhite,
    black: alphaScale(textPrimary),
  },
  onSuccess: textPrimary,
};

const paletteColor = (color: string, lightOpacity = 0.3) => ({
  light: alpha(color, lightOpacity),
  main: color,
  dark: darken(color, 0.2),
  contrastText: backgroundPaper,
});

export const NebulaFighterLightTheme = createTheme(
  NebulaFighterTheme,
  {
    colors: colorTokens,
    sidebar: {
      background: sidebarBackground,
      textColor: textPrimary,
      dividerBg: alpha(textPrimary, 0.08),
      menuItemColor: alpha(textPrimary, 0.78),
      menuItemColorActive: primary,
      menuItemBg: sidebarBackground,
      menuItemBgActive: alpha(primary, 0.1),
      menuItemIconColor: alpha(textPrimary, 0.42),
      menuItemIconColorActive: primary,
      menuItemHeadingColor: alpha(textPrimary, 0.52),
      boxShadow: `1px 0 0 ${alpha(textPrimary, 0.08)}`,
    },
    header: {
      background: headerBackground,
      boxShadow: `0px 1px 0px ${alpha(textPrimary, 0.08)}`,
      textColor: alpha(textPrimary, 0.72),
    },
    auth: {
      storyPanelBackground:
        "radial-gradient(circle at 24% 28%, rgba(140, 124, 240, 0.32), transparent 34%), linear-gradient(145deg, #EEF0FF 0%, #D7E0FF 68%)",
      storyTextPrimary: textPrimary,
      storyTextSecondary: alpha(textPrimary, 0.78),
      formPanelBackground: backgroundDefault,
      google: {
        background: "#fff",
        border: "#747775",
        text: "#1F1F1F",
        hoverBackground: "#f7f7f7",
        hoverBorder: "#5f6368",
      },
    },
    palette: {
      mode: "light",
      primary: paletteColor(primary, 0.25),
      secondary: paletteColor(textSecondary),
      success: paletteColor(success),
      warning: paletteColor(warning),
      error: paletteColor(error),
      info: paletteColor(info),
      text: {
        primary: textPrimary,
        secondary: alpha(textPrimary, 0.7),
        disabled: alpha(textPrimary, 0.45),
      },
      background: {
        paper: backgroundPaper,
        default: backgroundDefault,
      },
      divider: alpha(textPrimary, 0.12),
      action: {
        active: textPrimary,
        hover: alpha(primary, 0.12),
        selected: alpha(textPrimary, 0.08),
        disabled: alpha(textPrimary, 0.45),
        disabledBackground: alpha(textPrimary, 0.05),
        focus: alpha(textPrimary, 0.08),
      },
    },
    components: createComponents({
      mode: "light",
      colors: colorTokens,
      surfaceShadows: {
        card: "0px 10px 30px rgba(87, 103, 160, 0.10)",
        cardSm: "0px 6px 18px rgba(87, 103, 160, 0.08)",
        cardLg:
          "0 0rem 10rem 0 rgb(93 115 247 / 8%), 0 0.8rem 2.3rem rgb(111 130 156 / 9%), 0 0.2rem 0.7rem rgb(17 29 57 / 10%)",
        outlined: `0px 0px 2px ${alpha(textSecondary, 0.35)}`,
        tooltip: "0px 6px 18px rgba(87, 103, 160, 0.14)",
      },
      highlight: alpha(primary, 0.12),
      backdrop: alpha(darken(backgroundDefault, 0.6), 0.28),
      dialogBackground: backgroundPaper,
      helperText: alpha(textPrimary, 0.7),
      tabHover: textPrimary,
      avatarBackground: alpha(textPrimary, 0.7),
    }),
    typography: {
      h3: { color: textPrimary },
      subtitle1: { color: alpha(textPrimary, 0.7) },
      subtitle2: { color: alpha(textPrimary, 0.7) },
      caption: { color: alpha(textPrimary, 0.7) },
    },
  },
  {
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: backgroundDefault },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          head: { background: alpha(textPrimary, 0.04) },
          root: {
            "&.MuiTableRow-hover:hover": {
              backgroundColor: alpha(primary, 0.04),
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          colorSecondary: {
            background: alpha(textPrimary, 0.05),
            "&:hover": { background: alpha(textPrimary, 0.08) },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          thumb: {
            border: `1px solid ${alpha(textPrimary, 0.18)}`,
            boxShadow: `0px 9px 14px ${alpha(textPrimary, 0.08)}, 0px 2px 2px ${alpha(textPrimary, 0.08)}`,
          },
          track: {
            backgroundColor: alpha(textPrimary, 0.06),
            boxShadow: `inset 0px 1px 1px ${alpha(textPrimary, 0.08)}`,
          },
        },
      },
    },
  },
);
