import { Dark, Light, type ColorPalette } from "@/constants/Colors";
import {
    DarkTheme,
    DefaultTheme,
    type Theme
} from "expo-router/react-navigation";

function createTheme(colors: ColorPalette) {
    return {
        background: colors.background,
        foreground: colors.black,
        card: colors.card,
        cardForeground: colors.black,
        popover: colors.card,
        popoverForeground: colors.black,
        primary: colors.primary,
        primaryForeground: Light.black,
        secondary: colors.secondary,
        secondaryForeground: Light.black,
        muted: colors.light,
        mutedForeground: colors.darkGray,
        accent: colors.light,
        accentForeground: colors.black,
        destructive: "hsl(0 72% 45%)",
        destructiveForeground: colors.white,
        border: colors.border,
        input: colors.border,
        ring: colors.primary,
        radius: "1rem"
    };
}

export const THEME = {
    light: createTheme(Light),
    dark: createTheme(Dark)
};

function createNavigationTheme(base: Theme, colors: typeof THEME.light): Theme {
    return {
        ...base,
        colors: {
            background: colors.background,
            border: colors.border,
            card: colors.card,
            notification: colors.destructive,
            primary: colors.primary,
            text: colors.foreground
        }
    };
}

export const NAV_THEME = {
    light: createNavigationTheme(DefaultTheme, THEME.light),
    dark: createNavigationTheme(DarkTheme, THEME.dark)
};
