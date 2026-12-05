import { palettes, radius, type SemanticColors } from "@/constants/tokens";
import {
    DarkTheme,
    DefaultTheme,
    type Theme
} from "expo-router/react-navigation";

// Thème React Native Reusables : mêmes valeurs que les variables CSS de global.css
function createTheme(colors: SemanticColors) {
    return { ...colors, radius: `${radius.lg / 16}rem` };
}

export const THEME = {
    light: createTheme(palettes.light),
    dark: createTheme(palettes.dark)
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
