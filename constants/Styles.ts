import { ColorPalette, Light } from "./Colors";
import { dimensions, radius } from "./tokens";

// Carte de la refonte : fond de l'écran et bordure fine (pas d'aplat gris)
export function getCardStyle(colors: ColorPalette) {
    return {
        backgroundColor: colors.background,
        borderWidth: dimensions.borderWidth.thin,
        borderColor: colors.border,
        borderRadius: radius.lg
    } as const;
}

// Conservé pour compatibilité (contextes hors composants, thème clair par défaut)
export const Card = getCardStyle(Light);
