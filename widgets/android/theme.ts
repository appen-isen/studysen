import { Appearance } from "react-native";
import { palettes, type SemanticColors } from "@/constants/tokens";
import { loadStateFromStorage } from "@/stores/storage";

// Palette des widgets Android, dérivée des design tokens (constants/tokens.ts).
export type WidgetTheme = "light" | "dark";

// Le widget suit le thème choisi dans l'app (réglage « Thème » des paramètres),
// pas seulement celui du téléphone : un utilisateur en mode « Sombre » sur un
// téléphone clair voit un widget sombre. « system » (ou réglage absent)
// suit l'apparence du système.
export async function resolveWidgetTheme(): Promise<WidgetTheme> {
    const stored = await loadStateFromStorage("settings").catch(() => null);
    const preference =
        stored && typeof stored === "object" && !Array.isArray(stored)
            ? (stored as { theme?: unknown }).theme
            : undefined;
    if (preference === "dark" || preference === "light") return preference;
    return Appearance.getColorScheme() === "dark" ? "dark" : "light";
}

export type WidgetColors = {
    background: string;
    textPrimary: string;
    textSecondary: string;
};

// Dérivées de constants/tokens.ts (card / foreground / mutedForeground)
function toWidgetColors(colors: SemanticColors): WidgetColors {
    return {
        background: colors.card,
        textPrimary: colors.foreground,
        textSecondary: colors.mutedForeground
    };
}

const LIGHT_COLORS = toWidgetColors(palettes.light);
const DARK_COLORS = toWidgetColors(palettes.dark);

export function getWidgetColors(theme: WidgetTheme): WidgetColors {
    return theme === "dark" ? DARK_COLORS : LIGHT_COLORS;
}
