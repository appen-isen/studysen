import { palettes, primitives, type SemanticColors } from "./tokens";

function hexWithOpacity(hex: string, opacity: number) {
    const alpha = Math.round(opacity * 255)
        .toString(16)
        .padStart(2, "0");
    return `${hex}${alpha}`;
}

// Les valeurs proviennent de constants/tokens.ts (source unique)
function toLegacyTokens(colors: SemanticColors) {
    return {
        background: colors.background,
        foreground: colors.foreground,
        surface: colors.surface,
        primary: colors.primary,
        primaryForeground: colors.primaryForeground,
        muted: colors.mutedForeground,
        border: colors.border,
        error: colors.error,
        success: colors.success
    };
}

const lightTokens = toLegacyTokens(palettes.light);
const darkTokens = toLegacyTokens(palettes.dark);

function createPalette(tokens: typeof lightTokens, contrast: string) {
    return {
        ...tokens,
        black: tokens.foreground,
        darkGray: tokens.muted,
        gray: tokens.muted,
        lightGray: tokens.border,
        light: tokens.surface,
        white: primitives.white,
        card: tokens.surface,
        contrast,
        hexWithOpacity
    };
}

export const Light = createPalette(lightTokens, lightTokens.primary);
export const Dark = createPalette(darkTokens, primitives.gray600);

export type ColorPalette = typeof Light;

// Export par défaut conservé pour la compatibilité avec le code hors composants (ex: utils/colors.ts)
export default Light;
