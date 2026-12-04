import { Appearance } from "react-native";

// Palette des widgets Android, alignée sur constants/Colors.ts (card/black/gray).
export type WidgetTheme = "light" | "dark";

export function getWidgetTheme(): WidgetTheme {
    return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

export type WidgetColors = {
    background: string;
    textPrimary: string;
    textSecondary: string;
};

const LIGHT_COLORS: WidgetColors = {
    background: "#FFFFFF",
    textPrimary: "#141414",
    textSecondary: "#868686"
};

const DARK_COLORS: WidgetColors = {
    background: "#1E1E1E",
    textPrimary: "#F2F2F2",
    textSecondary: "#9A9A9E"
};

export function getWidgetColors(theme: WidgetTheme): WidgetColors {
    return theme === "dark" ? DARK_COLORS : LIGHT_COLORS;
}
