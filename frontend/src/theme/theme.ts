import { createContext, useContext, useMemo } from 'react';

export const themeIds = ['green', 'blue', 'beige'] as const;
export type ThemeId = (typeof themeIds)[number];

export const themeLabels: Record<ThemeId, string> = {
  green: 'Зелёная',
  blue: 'Синяя',
  beige: 'Бежевая',
};

type Palette = {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  border: string;
  primary: string;
  onPrimary: string;
  accentSurface: string;
  accentBorder: string;
  text: string;
  textSecondary: string;
  glassTint: string;
};

export function withOpacity(color: string, opacity: number) {
  return `${color}${Math.round(opacity * 255).toString(16).padStart(2, '0')}`;
}

function createTheme(palette: Palette) {
  return {
    colors: {
      ...palette,
      accentWash: withOpacity(palette.primary, 0.13),
      glassBorder: withOpacity(palette.text, 0.22),
      glassSurface: withOpacity(palette.glassTint, 0.85),
      error: '#FFB4AB',
    },
    spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
    radius: { md: 12, lg: 22 },
  };
}

export const themes = {
  green: createTheme({
    background: '#0A100D', surface: '#202A23', surfaceMuted: '#151E18', surfaceRaised: '#2B392D',
    border: '#354336', primary: '#D6F56A', onPrimary: '#18220D', accentSurface: '#29391E',
    accentBorder: '#66764C', text: '#F2F4EF', textSecondary: '#B9C6BA', glassTint: '#101B15',
  }),
  blue: createTheme({
    background: '#0B121C', surface: '#202D3E', surfaceMuted: '#151F2D', surfaceRaised: '#293B50',
    border: '#364B63', primary: '#AECFEC', onPrimary: '#132338', accentSurface: '#263C54',
    accentBorder: '#6281A0', text: '#F0F5FA', textSecondary: '#BAC9D8', glassTint: '#121F30',
  }),
  beige: createTheme({
    background: '#15110D', surface: '#302720', surfaceMuted: '#221B15', surfaceRaised: '#403329',
    border: '#514134', primary: '#E8CDAA', onPrimary: '#302014', accentSurface: '#453425',
    accentBorder: '#8C7257', text: '#FAF2E8', textSecondary: '#D4C3B3', glassTint: '#2B2119',
  }),
} satisfies Record<ThemeId, ReturnType<typeof createTheme>>;

export const theme = themes.green;
export type AppTheme = ReturnType<typeof createTheme>;

export const ThemeContext = createContext<AppTheme>(theme);

export function useTheme() {
  return useContext(ThemeContext);
}

export function useThemeStyles<Styles>(createStyles: (theme: AppTheme) => Styles) {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [createStyles, theme]);
}
