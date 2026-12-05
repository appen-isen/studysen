import { Dark, Light } from "@/constants/Colors";
import { useTheme, type ResolvedTheme } from "@/providers/ThemeProvider";

// Compatibilité : le thème est désormais résolu par <ThemeProvider> (providers/ThemeProvider.tsx).
// Préférer useTheme() dans le nouveau code.

// Retourne le thème actif ("light" | "dark")
export function useColorScheme_(): ResolvedTheme {
    return useTheme().resolvedTheme;
}

// Hook historique : retourne la palette de couleurs active (claire ou sombre)
export default function useColors() {
    return useColorScheme_() === "dark" ? Dark : Light;
}
