import React from 'react';
import { Theme } from '@mui/material';

import { NebulaFighterTheme } from './schemes/NebulaFighterTheme';
import { NebulaFighterLightTheme } from './schemes/NebulaFighterLightTheme';
import { DARK_THEME_NAME, LIGHT_THEME_NAME, normalizeThemeName } from './themeMode';


export function themeCreator(theme: string): Theme {
  return themeMap[normalizeThemeName(theme)];
}

interface AppThemeTokens {
  colors: {
    gradients: {
      blue3: string;
      orange1: string;
      purple3: string;
      black1: string;
    };
    shadows: {
      primary: string;
      warning: string;
      header: string;
      pageTitle: string;
    };
    alpha: {
      white: {
        5: string;
        10: string;
        30: string;
        50: string;
        70: string;
        100: string;
      };
      trueWhite: {
        5: string;
        10: string;
        30: string;
        50: string;
        70: string;
        100: string;
      };
      black: {
        5: string;
        10: string;
        30: string;
        50: string;
        70: string;
        100: string;
      };
    };
    secondary: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    primary: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    success: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    warning: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    error: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    info: {
      lighter: string;
      light: string;
      main: string;
      dark: string;
    };
    onSuccess: string;
    category: {
      family: string;
    };
    brand: {
      logoBackground: string;
    };
    chart: {
      medicationBar: string;
      medicationBarBorder: string;
      medicationBarShadow: string;
    };
  };
  general: {
    borderRadiusSm: string;
    borderRadius: string;
    borderRadiusLg: string;
  };
  sidebar: {
    background: React.CSSProperties['color'];
    boxShadow: React.CSSProperties['color'];
    width: string;
    textColor: React.CSSProperties['color'];
    dividerBg: React.CSSProperties['color'];
    menuItemColor: React.CSSProperties['color'];
    menuItemColorActive: React.CSSProperties['color'];
    menuItemBg: React.CSSProperties['color'];
    menuItemBgActive: React.CSSProperties['color'];
    menuItemIconColor: React.CSSProperties['color'];
    menuItemIconColorActive: React.CSSProperties['color'];
    menuItemHeadingColor: React.CSSProperties['color'];
  };
  header: {
    height: string;
    background: React.CSSProperties['color'];
    boxShadow: React.CSSProperties['color'];
    textColor: React.CSSProperties['color'];
  };
  auth: {
    storyPanelBackground: React.CSSProperties['background'];
    storyTextPrimary: React.CSSProperties['color'];
    storyTextSecondary: React.CSSProperties['color'];
    formPanelBackground: React.CSSProperties['color'];
    google: {
      background: string;
      border: string;
      text: string;
      hoverBackground: string;
      hoverBorder: string;
    };
  };
}

declare module '@mui/material/styles' {
  interface Theme extends AppThemeTokens {}

  interface ThemeOptions extends AppThemeTokens {}
}

const themeMap: { [key: string]: Theme } = {
  [DARK_THEME_NAME]: NebulaFighterTheme,
  [LIGHT_THEME_NAME]: NebulaFighterLightTheme
};
