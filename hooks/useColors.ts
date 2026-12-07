import { useMemo } from "react";
import { Dark, Light } from "@/constants/Colors";
import { useTheme, type ResolvedTheme } from "@/providers/ThemeProvider";

// Compatibilité : le thème est désormais résolu par <ThemeProvider> (providers/ThemeProvider.tsx).
// Préférer useTheme() dans le nouveau code.

// Retourne le thème actif ("light" | "dark")
export function useColorScheme_(): ResolvedTheme {
    return useTheme().resolvedTheme;
}

// Hook historique : retourne la palette de couleurs active (claire ou sombre),
// avec la couleur d'accentuation choisie dans les réglages
export default function useColors() {
    const { resolvedTheme, colors } = useTheme();
    return useMemo(() => {
        const base = resolvedTheme === "dark" ? Dark : Light;
        return {
            ...base,
            primary: colors.primary,
            primaryForeground: colors.primaryForeground
        };
    }, [resolvedTheme, colors.primary, colors.primaryForeground]);
}
