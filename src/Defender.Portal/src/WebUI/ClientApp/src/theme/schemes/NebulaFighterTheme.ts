import {
  alpha,
  createTheme,
  darken,
  lighten,
  Theme,
  ThemeOptions,
} from "@mui/material";

const themeColors = {
  primary: "#8C7CF0",
  secondary: "#9EA4C1",
  success: "#57CA22",
  warning: "#FFA319",
  error: "#FF1943",
  info: "#33C2FF",
  black: "#CBCCD2",
  white: "#111633",
  primaryAlt: "#111633",
  trueWhite: "#ffffff",
  bodyBg: "#070C27",
  divider: "#272C48",
};

export const alphaScale = (color: string) => ({
  5: alpha(color, 0.02),
  10: alpha(color, 0.1),
  30: alpha(color, 0.3),
  50: alpha(color, 0.5),
  70: alpha(color, 0.7),
  100: color,
});

export const colorScale = (color: string, lightOpacity = 0.3) => ({
  lighter: alpha(color, 0.1),
  light: alpha(color, lightOpacity),
  main: color,
  dark: darken(color, 0.2),
});

export const familyEventColor = "#ef719c";

export const medicationChartColors = {
  medicationBar: themeColors.trueWhite,
  medicationBarBorder: "rgba(15, 23, 42, 0.2)",
  medicationBarShadow: "0 1px 4px rgba(15, 23, 42, 0.18)",
};

const cardShadow = "0px 0px 2px #6A7199";

const colorTokens = {
  gradients: {
    blue3: "linear-gradient(127.55deg, #141E30 3.73%, #243B55 92.26%)",
    orange1: "linear-gradient(135deg, #FCCF31 0%, #F55555 100%)",
    purple3: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    black1: "linear-gradient(100.66deg, #434343 6.56%, #000000 93.57%)",
  },
  shadows: {
    primary:
      "0px 1px 4px rgba(112, 99, 192, 0.25), 0px 3px 12px 2px rgba(112, 99, 192, 0.35)",
    warning:
      "0px 1px 4px rgba(255, 163, 25, 0.25), 0px 3px 12px 2px rgba(255, 163, 25, 0.35)",
    header: `0 1px 0 ${alpha(lighten(themeColors.primary, 0.7), 0.15)}, 0px 2px 8px -3px rgba(0, 0, 0, 0.2), 0px 5px 22px -4px rgba(0, 0, 0, .1)`,
    pageTitle: `0 1px 0 ${alpha(lighten(themeColors.primary, 0.7), 0.15)}, 0px 2px 4px -3px rgba(0, 0, 0, 0.2), 0px 5px 12px -4px rgba(0, 0, 0, .1)`,
  },
  alpha: {
    white: alphaScale(themeColors.white),
    trueWhite: alphaScale(themeColors.trueWhite),
    black: alphaScale(themeColors.black),
  },
  secondary: colorScale(themeColors.secondary),
  primary: colorScale(themeColors.primary),
  success: colorScale(themeColors.success),
  warning: colorScale(themeColors.warning),
  error: colorScale(themeColors.error),
  info: colorScale(themeColors.info),
  onSuccess: themeColors.primaryAlt,
  category: { family: familyEventColor },
  brand: { logoBackground: "#e5f7f3" },
  chart: medicationChartColors,
};

export interface ComponentScheme {
  mode: "light" | "dark";
  colors: Theme["colors"];
  surfaceShadows: {
    card: string;
    cardSm: string;
    cardLg: string;
    outlined: string;
    tooltip: string;
  };
  highlight: string;
  backdrop: string;
  dialogBackground: string;
  helperText: string;
  tabHover: string;
  avatarBackground: string;
}

export const createComponents = ({
  mode,
  colors,
  surfaceShadows,
  highlight,
  backdrop,
  dialogBackground,
  helperText,
  tabHover,
  avatarBackground,
}: ComponentScheme): ThemeOptions["components"] => {
  const strongPrimary = alpha(colors.primary.main, 0.85);

  return {
    MuiBackdrop: {
      styleOverrides: {
        root: {
          backgroundColor: backdrop,
          backdropFilter: "blur(2px)",

          "&.MuiBackdrop-invisible": {
            backgroundColor: "transparent",
            backdropFilter: "blur(2px)",
          },
        },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: {
          textTransform: "none",
          marginLeft: 6,
          marginRight: 6,
          fontWeight: "bold",
          fontSize: 12,
          color: helperText,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundColor: dialogBackground,
        },
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        "html, body": {
          width: "100%",
          height: "100%",
        },
        body: {
          display: "flex",
          flexDirection: "column",
          minHeight: "100%",
          width: "100%",
          flex: 1,
        },
        "#root": {
          width: "100%",
          height: "100%",
          display: "flex",
          flex: 1,
          flexDirection: "column",
        },
        html: {
          display: "flex",
          flexDirection: "column",
          minHeight: "100%",
          width: "100%",
          scrollbarColor: `${colors.primary.light} transparent`,
          scrollbarWidth: "thin",
          MozOsxFontSmoothing: "grayscale",
          WebkitFontSmoothing: "antialiased",
        },
        "*": {
          scrollbarWidth: "thin",
          scrollbarColor: `${colors.primary.light} transparent`,
        },
        "*::-webkit-scrollbar": {
          width: 6,
          height: 6,
        },
        "*::-webkit-scrollbar-track": {
          background: "transparent",
        },
        "*::-webkit-scrollbar-thumb": {
          backgroundColor: colors.primary.light,
          borderRadius: 8,
          border: "2px solid transparent",
          backgroundClip: "content-box",
        },
        "*::-webkit-scrollbar-thumb:hover": {
          backgroundColor: colors.primary.main,
        },
        "*::-webkit-scrollbar-corner": {
          background: "transparent",
        },
        ".MuiPickersPopper-paper .MuiMultiSectionDigitalClockSection-root, .MuiPickersModalDialog-root .MuiMultiSectionDigitalClockSection-root, .MuiPickersPopper-paper .MuiDigitalClock-list, .MuiPickersModalDialog-root .MuiDigitalClock-list": {
          scrollbarWidth: "thin",
          scrollbarColor: `${colors.primary.light} transparent`,
          scrollbarGutter: "stable",
        },
        ".MuiPickersPopper-paper .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar, .MuiPickersModalDialog-root .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar, .MuiPickersPopper-paper .MuiDigitalClock-list::-webkit-scrollbar, .MuiPickersModalDialog-root .MuiDigitalClock-list::-webkit-scrollbar": {
          width: 4,
        },
        ".MuiPickersPopper-paper .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-track, .MuiPickersModalDialog-root .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-track, .MuiPickersPopper-paper .MuiDigitalClock-list::-webkit-scrollbar-track, .MuiPickersModalDialog-root .MuiDigitalClock-list::-webkit-scrollbar-track": {
          background: "transparent",
        },
        ".MuiPickersPopper-paper .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-thumb, .MuiPickersModalDialog-root .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-thumb, .MuiPickersPopper-paper .MuiDigitalClock-list::-webkit-scrollbar-thumb, .MuiPickersModalDialog-root .MuiDigitalClock-list::-webkit-scrollbar-thumb": {
          backgroundColor: colors.primary.light,
          borderRadius: 8,
        },
        ".MuiPickersPopper-paper .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-thumb:hover, .MuiPickersModalDialog-root .MuiMultiSectionDigitalClockSection-root::-webkit-scrollbar-thumb:hover, .MuiPickersPopper-paper .MuiDigitalClock-list::-webkit-scrollbar-thumb:hover, .MuiPickersModalDialog-root .MuiDigitalClock-list::-webkit-scrollbar-thumb:hover": {
          backgroundColor: colors.primary.main,
        },
        ".child-popover .MuiPaper-root .MuiList-root": {
          flexDirection: "column",
        },
        "#nprogress": {
          pointerEvents: "none",
        },
        "#nprogress .bar": {
          background: strongPrimary,
        },
        "#nprogress .spinner-icon": {
          borderTopColor: strongPrimary,
          borderLeftColor: strongPrimary,
        },
        "#nprogress .peg": {
          boxShadow:
            "0 0 15px " +
            strongPrimary +
            ", 0 0 8px" +
            colors.primary.light,
        },
        ":root": {
            colorScheme: mode,
        },
        code: {
          background: alpha(colors.info.main, 0.85),
          color: colors.alpha.black[100],
          borderRadius: 4,
          padding: 4,
        },
        "@keyframes ripple": {
          "0%": {
            transform: "scale(.8)",
            opacity: 1,
          },
          "100%": {
            transform: "scale(2.8)",
            opacity: 0,
          },
        },
        "@keyframes float": {
          "0%": {
            transform: "translate(0%, 0%)",
          },
          "100%": {
            transform: "translate(3%, 3%)",
          },
        },
      },
    },
    MuiSelect: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        select: {
          minHeight: "auto",
          display: "flex",
          alignItems: "center",
        },
        icon: {
          top: "calc(50% - 14px)",
          "&.MuiSelect-iconOutlined": {
            color: colors.alpha.black[50],
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          minHeight: 38,

          "& .MuiInputAdornment-positionEnd.MuiInputAdornment-outlined": {
            paddingRight: 6,
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: colors.alpha.black[50],
          },
          "&.Mui-focused:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: colors.primary.main,
          },
        },
      },
    },
    MuiListSubheader: {
      styleOverrides: {
        colorPrimary: {
          fontWeight: "bold",
          lineHeight: "34px",
          fontSize: 12,
          background: colors.alpha.black[5],
          color: colors.alpha.black[70],
        },
      },
    },
    MuiCardHeader: {
      styleOverrides: {
        action: {
          marginTop: -3,
          marginBottom: -3,
        },
        title: {
          fontSize: 14,
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: 14,

          "&:last-child": {
            paddingBottom: 14,
          },
        },
      },
    },
    MuiRadio: {
      styleOverrides: {
        root: {
          borderRadius: "50px",
        },
      },
    },
    MuiChip: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        root: {
          height: 26,
          fontSize: 12,
          borderRadius: 6,
        },
        label: {
          paddingLeft: 8,
          paddingRight: 8,
        },
        colorSecondary: {
          background: colors.alpha.black[5],
          color: colors.alpha.black[100],

          "&:hover": {
            background: colors.alpha.black[10],
          },
        },
        deleteIcon: {
          color: colors.alpha.black[50],

          "&:hover": {
            color: colors.alpha.black[70],
          },
        },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          boxShadow: "none",

          "&.Mui-expanded": {
            margin: 0,
          },
          "&::before": {
            display: "none",
          },
        },
      },
    },
    MuiAvatar: {
      styleOverrides: {
        root: {
          fontSize: 13,
          fontWeight: "bold",
        },
        colorDefault: {
          background: avatarBackground,
          color: themeColors.trueWhite,
        },
      },
    },
    MuiAvatarGroup: {
      styleOverrides: {
        root: {
          alignItems: "center",
        },
        avatar: {
          background: colors.alpha.black[10],
          fontSize: 12,
          color: colors.alpha.black[70],
          fontWeight: "bold",

          "&:first-of-type": {
            border: 0,
            background: "transparent",
          },
        },
      },
    },
    MuiListItemAvatar: {
      styleOverrides: {
        alignItemsFlexStart: {
          marginTop: 0,
        },
      },
    },
    MuiPaginationItem: {
      styleOverrides: {
        page: {
          fontSize: 12,
          fontWeight: "bold",
          transition: "all .2s",
        },
        root: {
          "&.Mui-selected": {
            boxShadow: colors.shadows.primary,
          },
          "&.MuiButtonBase-root:hover": {
            background: colors.alpha.black[5],
          },
          "&.Mui-selected.MuiButtonBase-root:hover": {
            background: colors.primary.main,
          },
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableRipple: true,
        size: "small",
      },
      styleOverrides: {
        root: {
          fontWeight: "bold",
          fontSize: 13,
          textTransform: "none",
          minHeight: 30,
          paddingLeft: 12,
          paddingRight: 12,

          ".MuiSvgIcon-root": {
            transition: "all .2s",
          },
          "&.MuiButton-contained.MuiButton-colorPrimary": {
            "--variant-containedBg": colors.primary.dark,
            "--variant-containedColor": themeColors.trueWhite,
          },
          "@media (hover: hover)": {
            "&.MuiButton-contained.MuiButton-colorPrimary:hover": {
              backgroundColor: darken(colors.primary.main, 0.3),
            },
          },
          "&.MuiButton-textSizeSmall": { padding: "4px 8px" },
          "&.MuiButton-textSizeMedium": { padding: "6px 10px" },
          "&.MuiButton-textSizeLarge": { padding: "8px 12px" },
        },
        endIcon: {
          marginRight: -8,
        },
        sizeSmall: {
          padding: "4px 12px",
          lineHeight: 1.5,
        },
        sizeMedium: {
          padding: "6px 14px",
        },
        sizeLarge: {
          padding: "9px 18px",
        },
      },
    },
    MuiButtonBase: {
      defaultProps: {
        disableRipple: false,
      },
      styleOverrides: {
        root: {
          borderRadius: 6,
        },
      },
    },
    // Tier 1t (Toggle): must render identically to Tier 1 (MuiButton) - minHeight 30,
    // fontSize 13, bold, lineHeight 1.5, textTransform "none". This block used to be
    // colour-only, which left ToggleButton on MUI's built-in ~44px/0.8125rem defaults.
    // fontSize is repeated in root AND in each sizeSmall/Medium/Large slot (not just root)
    // because theme styleOverrides slots are merged by SOURCE ORDER, not CSS specificity -
    // MUI's own built-in per-size rem-based fontSize can still win over a root-only
    // override for that slot, so both must agree on 13 to be safe regardless of which one
    // is serialized last.
    MuiToggleButton: {
      defaultProps: {
        disableRipple: true,
        size: "small",
      },
      styleOverrides: {
        root: {
          color: colors.primary.main,
          background: colors.alpha.white[100],
          transition: "all .2s",
          fontWeight: "bold",
          fontSize: 13,
          lineHeight: 1.5,
          textTransform: "none",
          minHeight: 30,
          paddingLeft: 12,
          paddingRight: 12,

          "&:hover, &.Mui-selected, &.Mui-selected:hover": {
            color: themeColors.trueWhite,
            background: colors.primary.main,
          },
        },
        sizeSmall: {
          padding: "4px 12px",
          fontSize: 13,
        },
        sizeMedium: {
          padding: "6px 14px",
          fontSize: 13,
        },
        sizeLarge: {
          padding: "9px 18px",
          fontSize: 13,
        },
      },
    },
    // ToggleButtonGroup pushes `size` into React context for its ToggleButton children,
    // which beats MuiToggleButton.defaultProps above (MUI prop-resolution priority is
    // inProps > contextProps > themeDefaultProps). Without this block every GROUPED
    // toggle (e.g. Travel Calendar's Pending/Declined filter) would stay on MUI's
    // "medium" context default regardless of MuiToggleButton.defaultProps.size - this was
    // the actual cause of the reported sizing bug.
    MuiToggleButtonGroup: {
      defaultProps: {
        size: "small",
      },
    },
    MuiIconButton: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: 6,

          "& .MuiTouchRipple-root": {
            borderRadius: 8,
          },
        },
        sizeSmall: {
          padding: 3,
        },
      },
    },
    // Icons pinned to plain px instead of MUI's built-in rem-based fontSizeSmall/Medium/
    // Large. These px values (20/24/35) are MUI's own nominal pxToRem(20/24/35) output AT
    // the 16px base root - below the 1280px breakpoint (where custom.css hasn't scaled
    // html{font-size} yet) this renders byte-identical to today; it only removes the
    // unintended growth above that breakpoint, where rem-based icons were scaling with the
    // page but buttons around them were not. fontSize="inherit" and an explicit per-call
    // sx={{fontSize:n}} both still win over this default.
    MuiSvgIcon: {
      styleOverrides: {
        fontSizeSmall: {
          fontSize: 20,
        },
        fontSizeMedium: {
          fontSize: 24,
        },
        fontSizeLarge: {
          fontSize: 35,
        },
      },
    },
    MuiListItemText: {
      styleOverrides: {
        root: {
          margin: 0,
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          "& .MuiTouchRipple-root": {
            opacity: 0.3,
          },
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          background: colors.alpha.black[10],
          border: 0,
          height: 1,
        },
        vertical: {
          height: "auto",
          width: 1,

          "&.MuiDivider-flexItem.MuiDivider-fullWidth": {
            height: "auto",
          },
          "&.MuiDivider-absolute.MuiDivider-fullWidth": {
            height: "100%",
          },
        },
        withChildren: {
          "&:before, &:after": {
            border: 0,
          },
        },
        wrapper: {
          background: colors.alpha.white[100],
          fontWeight: "bold",
          height: 24,
          lineHeight: "24px",
          marginTop: -12,
          color: "inherit",
          textTransform: "uppercase",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          padding: 0,
        },
        elevation0: {
          boxShadow: "none",
        },
        elevation: {
          boxShadow: surfaceShadows.card,
        },
        elevation2: {
          boxShadow: surfaceShadows.cardSm,
        },
        elevation24: {
          boxShadow: surfaceShadows.cardLg,
        },
        outlined: {
          boxShadow: surfaceShadows.outlined,
        },
      },
    },
    MuiLink: {
      defaultProps: {
        underline: "hover",
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          height: 5,
        },
      },
    },
    MuiSlider: {
      styleOverrides: {
        root: {
          "& .MuiSlider-valueLabelCircle, .MuiSlider-valueLabelLabel": {
            transform: "none",
          },
          "& .MuiSlider-valueLabel": {
            borderRadius: 6,
            background: colors.alpha.black[100],
            color: colors.alpha.white[100],
          },
        },
      },
    },
    MuiList: {
      styleOverrides: {
        root: {
          padding: 0,

          "& .MuiListItem-button": {
            transition: "all .2s",

            "& > .MuiSvgIcon-root": {
              minWidth: 34,
            },

            "& .MuiTouchRipple-root": {
              opacity: 0.2,
            },
          },
          "& .MuiListItem-root.MuiButtonBase-root.Mui-selected": {
            backgroundColor: colors.alpha.black[10],
          },
          "& .MuiMenuItem-root.MuiButtonBase-root:active": {
            backgroundColor: highlight,
          },
          "& .MuiMenuItem-root.MuiButtonBase-root .MuiTouchRipple-root": {
            opacity: 0.2,
          },
        },
        padding: {
          padding: "8px",

          "& .MuiListItem-button": {
            borderRadius: 6,
            margin: "1px 0",
          },
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          height: 34,
          minHeight: 34,
          overflow: "visible",
        },
        indicator: {
          height: 34,
          minHeight: 34,
          borderRadius: 6,
          border: "1px solid " + colors.primary.dark,
          boxShadow: "0px 2px 10px " + colors.primary.light,
        },
        scrollableX: {
          overflow: "visible !important",
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          padding: 0,
          height: 34,
          minHeight: 34,
          borderRadius: 6,
          transition: "color .2s",
          textTransform: "capitalize",

          "&.MuiButtonBase-root": {
            minWidth: "auto",
            paddingLeft: 14,
            paddingRight: 14,
            marginRight: 4,
          },
          "&.Mui-selected, &.Mui-selected:hover": {
            color: themeColors.trueWhite,
            zIndex: 5,
          },
          "&:hover": {
            color: tabHover,
          },
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          padding: 8,
        },
        list: {
          padding: 8,

          "& .MuiMenuItem-root.MuiButtonBase-root": {
            fontSize: 13,
            marginTop: 1,
            marginBottom: 1,
            transition: "all .2s",
            color: colors.alpha.black[70],

            "& .MuiTouchRipple-root": {
              opacity: 0.2,
            },

            "&:hover, &:active, &.active, &.Mui-selected": {
              color: colors.alpha.black[100],
              background: highlight,
            },
          },
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          background: "transparent",
          transition: "all .2s",

          "&:hover, &:active, &.active, &.Mui-selected": {
            color: colors.alpha.black[100],
            background: highlight,
          },
          "&.Mui-selected:hover": {
            background: highlight,
          },
        },
      },
    },
    MuiListItem: {
      styleOverrides: {
        root: {
          "&.MuiButtonBase-root": {
            color: colors.secondary.main,

            "&:hover, &:active, &.active, &.Mui-selected": {
              color: colors.alpha.black[100],
              background: highlight,
            },
          },
        },
      },
    },
    MuiAutocomplete: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        tag: {
          margin: 1,
        },
        root: {
          ".MuiAutocomplete-inputRoot.MuiOutlinedInput-root .MuiAutocomplete-endAdornment":
            {
              right: 14,
            },
        },
        clearIndicator: {
          background: alpha(colors.error.main, 0.2),
          color: colors.error.main,
          marginRight: 8,

          "&:hover": {
            background: alpha(colors.error.main, 0.3),
          },
        },
        popupIndicator: {
          color: colors.alpha.black[70],

          "&:hover": {
            background: highlight,
          },
        },
      },
    },
    MuiTablePagination: {
      defaultProps: {
        slotProps: {
          select: {
            size: "small",
          }
        },
      },
      styleOverrides: {
        root: {
          overflow: "visible",
          "& .MuiInputBase-root": {
            fontSize: 12,
            marginRight: 4,
          },
          "& .MuiTablePagination-actions": {
            marginLeft: 4,
          },
          "& .MuiTablePagination-actions .MuiIconButton-root": {
            padding: 3,
          },
        },
        toolbar: {
          minHeight: 32,
          paddingLeft: "0 !important",
          paddingRight: "0 !important",
          paddingTop: "0 !important",
          paddingBottom: "0 !important",
        },
        selectLabel: {
          fontSize: 12,
          lineHeight: 1.2,
          margin: 0,
        },
        displayedRows: {
          fontSize: 12,
          lineHeight: 1.2,
          margin: 0,
        },
        select: {
          paddingTop: 2,
          paddingBottom: 2,
          minHeight: 0,
          "&:focus": {
            backgroundColor: "transparent",
          },
        },
      },
    },
    MuiToolbar: {
      styleOverrides: {
        root: {
          minHeight: "0 !important",
          padding: "0 !important",
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        head: {
          background: colors.alpha.black[5],
        },
        root: {
          transition: "background-color .2s",

          "&.MuiTableRow-hover:hover": {
            backgroundColor: alpha(colors.alpha.black[5], 0.05),
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottomColor: colors.alpha.black[10],
          fontSize: 13,
          paddingTop: 10,
          paddingBottom: 10,
          paddingLeft: 12,
          paddingRight: 12,
          lineHeight: 1.3,
        },
        head: {
          textTransform: "uppercase",
          fontSize: 12,
          fontWeight: "bold",
          color: colors.alpha.black[70],
          letterSpacing: "0.03em",
          paddingTop: 12,
          paddingBottom: 12,
        },
      },
    },
    MuiTable: {
      defaultProps: {
        size: "small",
      },
    },
    MuiAlert: {
      styleOverrides: {
        message: {
          lineHeight: 1.5,
          fontSize: 13,
        },
        root: {
          "&.MuiAlert-standardInfo": {
            color: colors.info.main,
          },
        },
        action: {
          color: colors.alpha.black[70],
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: colors.alpha.white["100"],
          color: colors.alpha.black["100"],
          border: `1px solid ${alpha(colors.alpha.black["100"], 0.12)}`,
          boxShadow: surfaceShadows.tooltip,
          padding: "6px 12px",
          fontSize: 12,
        },
        arrow: {
          color: colors.alpha.white["100"],
        },
      },
    },
    MuiInputBase: {
      styleOverrides: {
        root: {
          fontSize: 13,
        },
        input: {
          paddingTop: 10,
          paddingBottom: 10,
          "&.MuiInputBase-inputSizeSmall": {
            paddingTop: 8,
            paddingBottom: 8,
          },
        },
      },
    },
    MuiTextField: {
      defaultProps: {
        size: "small",
      },
    },
    MuiFormControl: {
      defaultProps: {
        size: "small",
      },
    },
    MuiFormControlLabel: {
      styleOverrides: {
        label: {
          fontSize: 13,
        },
      },
    },
    MuiSwitch: {
      styleOverrides: {
        root: {
          height: 30,
          overflow: "visible",

          "& .MuiButtonBase-root": {
            position: "absolute",
            padding: 5,
            transition:
              "left 150ms cubic-bezier(0.4, 0, 0.2, 1) 0ms,transform 150ms cubic-bezier(0.4, 0, 0.2, 1) 0ms",
          },
          "& .MuiIconButton-root": {
            borderRadius: 100,
          },
          "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": {
            opacity: 0.3,
          },
        },
        thumb: {
          border: "1px solid " + colors.alpha.black[30],
          boxShadow:
            "0px 9px 14px " +
            colors.alpha.black[10] +
            ", 0px 2px 2px " +
            colors.alpha.black[10],
        },
        track: {
          backgroundColor: colors.alpha.black[5],
          border: "1px solid " + colors.alpha.black[10],
          boxShadow: "inset 0px 1px 1px " + colors.alpha.black[10],
          opacity: 1,
        },
        colorPrimary: {
          "& .MuiSwitch-thumb": {
            backgroundColor: colors.alpha.white[100],
          },

          "&.Mui-checked .MuiSwitch-thumb": {
            backgroundColor: colors.primary.main,
          },
        },
      },
    },
    MuiStepper: {
      styleOverrides: {
        root: {
          paddingTop: 20,
          paddingBottom: 20,
          background: colors.alpha.black[5],
        },
      },
    },
    MuiStepIcon: {
      styleOverrides: {
        root: {
          "&.MuiStepIcon-completed": {
            color: colors.success.main,
          },
        },
      },
    },
    MuiTypography: {
      defaultProps: {
        variantMapping: {
          h1: "h1",
          h2: "h2",
          h3: "div",
          h4: "div",
          h5: "div",
          h6: "div",
          subtitle1: "div",
          subtitle2: "div",
          body1: "div",
          body2: "div",
        },
      },
      styleOverrides: {
        gutterBottom: {
          marginBottom: 4,
        },
        root: {
          "&.MuiTypography-paragraph": {
            fontSize: 17,
            lineHeight: 1.7,
          },
        },
      },
    },
  };
};

export const NebulaFighterTheme = createTheme({
  // direction: i18n.dir(),
  colors: colorTokens,
  general: {
    borderRadiusSm: "4px",
    borderRadius: "8px",
    borderRadiusLg: "10px",
  },
  sidebar: {
    background: themeColors.primaryAlt,
    textColor: themeColors.secondary,
    dividerBg: themeColors.divider,
    menuItemColor: themeColors.secondary,
    menuItemColorActive: themeColors.trueWhite,
    menuItemBg: themeColors.primaryAlt,
    menuItemBgActive: "rgba(43, 48, 77, .6)",
    menuItemIconColor: "#444A6B",
    menuItemIconColorActive: themeColors.trueWhite,
    menuItemHeadingColor: themeColors.secondary,
    boxShadow: `1px 0 0 ${themeColors.divider}`,
    width: "236px",
  },
  header: {
    height: "68px",
    background: themeColors.primaryAlt,
    boxShadow: `0px 1px 0px ${themeColors.divider}`,
    textColor: themeColors.secondary,
  },
  auth: {
    storyPanelBackground:
      "radial-gradient(circle at 24% 28%, rgba(126, 104, 255, 0.48), transparent 34%), linear-gradient(145deg, #17124a 0%, #080d2b 68%)",
    storyTextPrimary: themeColors.trueWhite,
    storyTextSecondary: "rgba(255,255,255,0.76)",
    formPanelBackground: themeColors.bodyBg,
    google: {
      background: "#131314",
      border: "#8E918F",
      text: "#E3E3E3",
      hoverBackground: "#1f1f20",
      hoverBorder: "#A8ABAF",
    },
  },
  spacing: 8,
  palette: {
    common: {
      black: colorTokens.alpha.black[100],
      white: colorTokens.alpha.white[100],
    },
    mode: "dark",
    primary: {
      light: colorTokens.primary.light,
      main: colorTokens.primary.main,
      dark: colorTokens.primary.dark,
      contrastText: themeColors.trueWhite,
    },
    secondary: {
      light: alpha(themeColors.secondary, 0.6),
      main: colorTokens.secondary.main,
      dark: colorTokens.secondary.dark,
    },
    error: {
      light: colorTokens.error.light,
      main: colorTokens.error.main,
      dark: colorTokens.error.dark,
      contrastText: themeColors.trueWhite,
    },
    success: {
      light: colorTokens.success.light,
      main: colorTokens.success.main,
      dark: colorTokens.success.dark,
      contrastText: themeColors.trueWhite,
    },
    info: {
      light: colorTokens.info.light,
      main: colorTokens.info.main,
      dark: colorTokens.info.dark,
      contrastText: themeColors.trueWhite,
    },
    warning: {
      light: colorTokens.warning.light,
      main: colorTokens.warning.main,
      dark: colorTokens.warning.dark,
      contrastText: themeColors.trueWhite,
    },
    text: {
      primary: colorTokens.alpha.black[100],
      secondary: colorTokens.alpha.black[70],
      disabled: colorTokens.alpha.black[50],
    },
    background: {
      paper: colorTokens.alpha.white[100],
      default: themeColors.bodyBg,
    },
    action: {
      active: colorTokens.alpha.black[100],
      hover: alpha(themeColors.primary, 0.85),
      hoverOpacity: 0.1,
      selected: colorTokens.alpha.black[10],
      selectedOpacity: 0.1,
      disabled: colorTokens.alpha.black[50],
      disabledBackground: colorTokens.alpha.black[5],
      disabledOpacity: 0.38,
      focus: colorTokens.alpha.black[10],
      focusOpacity: 0.05,
      activatedOpacity: 0.12,
    },
  },
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 960,
      lg: 1280,
      xl: 1840,
    },
  },
  components: createComponents({
    mode: "dark",
    colors: colorTokens,
    surfaceShadows: {
      card: cardShadow,
      cardSm: cardShadow,
      cardLg:
        "0 0rem 14rem 0 rgb(255 255 255 / 20%), 0 0.8rem 2.3rem rgb(111 130 156 / 3%), 0 0.2rem 0.7rem rgb(17 29 57 / 15%)",
      outlined: cardShadow,
      tooltip: cardShadow,
    },
    highlight: alpha(themeColors.primary, 0.2),
    backdrop: alpha(darken(themeColors.bodyBg, 0.5), 0.4),
    dialogBackground: darken(themeColors.primaryAlt, 0.5),
    helperText: alpha(themeColors.trueWhite, 0.7),
    tabHover: alpha(themeColors.trueWhite, 0.7),
    avatarBackground: alpha(themeColors.black, 0.3),
  }),
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily:
      '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji"',
    h1: {
      fontWeight: 700,
      fontSize: 32,
    },
    h2: {
      fontWeight: 700,
      fontSize: 27,
    },
    h3: {
      fontWeight: 700,
      fontSize: 22,
      lineHeight: 1.4,
      color: colorTokens.alpha.black[100],
    },
    h4: {
      fontWeight: 700,
      fontSize: 15,
    },
    h5: {
      fontWeight: 700,
      fontSize: 13,
    },
    h6: {
      fontSize: 14,
    },
    body1: {
      fontSize: 13,
    },
    body2: {
      fontSize: 13,
    },
    button: {
      fontWeight: 600,
      fontSize: 13,
    },
    caption: {
      fontSize: 12,
      textTransform: "uppercase",
      color: colorTokens.alpha.black[50],
    },
    subtitle1: {
      fontSize: 13,
      color: colorTokens.alpha.black[70],
    },
    subtitle2: {
      fontWeight: 400,
      fontSize: 13,
      color: colorTokens.alpha.black[70],
    },
    overline: {
      fontSize: 12,
      fontWeight: 700,
      textTransform: "uppercase",
    },
  },
  shadows: [
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
    "none",
  ],
});
