/**
 * Source unique des design tokens de Studysen.
 *
 * Ce fichier ne dépend d'aucun module React Native : il est lu par les
 * composants (via constants/Colors.ts et hooks/useColors.ts), par les widgets
 * Android et par les tests. global.css en est le miroir pour NativeWind ;
 * la parité est vérifiée par __tests__/tokens.test.ts.
 *
 * Documentation : docs/design-system/tokens.md
 */

// 1. Couleurs primitives : valeurs brutes, jamais utilisées directement par les composants
export const primitives = {
    white: "#FFFFFF",
    black: "#000000",
    gray50: "#F7F9F9",
    gray100: "#EFF3F4",
    gray150: "#E7E9EA",
    gray400: "#8B98A5",
    gray450: "#7C8A96",
    gray500: "#536471",
    gray600: "#3A3A3C",
    gray700: "#2F3336",
    gray750: "#202327",
    gray800: "#16181C",
    gray900: "#0F1419",
    red400: "#F87171",
    red600: "#DC2626",
    green400: "#4ADE80",
    green700: "#15803D",
    amber400: "#FBBF24",
    amber700: "#B45309",
    blue500: "#1D9BF0",
    blue700: "#0369A1",
    orange400: "#FB923C",
    orange700: "#C2410C",
    purple400: "#A78BFA",
    purple600: "#7C3AED",
    teal400: "#2DD4BF",
    teal700: "#0F766E",
    indigo400: "#818CF8",
    indigo600: "#4F46E5",
    pink400: "#F472B6",
    pink600: "#DB2777",
    isenRed: "#E30613"
} as const;

// 2. Couleurs sémantiques : nommées selon leur rôle (contrat shadcn / React Native Reusables)
export type SemanticColors = {
    background: string;
    foreground: string;
    surface: string;
    card: string;
    cardForeground: string;
    popover: string;
    popoverForeground: string;
    primary: string;
    primaryForeground: string;
    secondary: string;
    secondaryForeground: string;
    muted: string;
    mutedForeground: string;
    accent: string;
    accentForeground: string;
    destructive: string;
    destructiveForeground: string;
    border: string;
    input: string;
    ring: string;
    error: string;
    success: string;
    warning: string;
    info: string;
    // Couleur de marque (logo, illustrations) : jamais pour les actions ni le texte courant
    brand: string;
};

export type ColorSchemeName = "light" | "dark";

// 3. Palettes claire et sombre
export const palettes: Record<ColorSchemeName, SemanticColors> = {
    light: {
        background: primitives.white,
        foreground: primitives.gray900,
        surface: primitives.gray50,
        card: primitives.gray50,
        cardForeground: primitives.gray900,
        popover: primitives.gray50,
        popoverForeground: primitives.gray900,
        primary: primitives.gray900,
        primaryForeground: primitives.white,
        secondary: primitives.gray50,
        secondaryForeground: primitives.gray900,
        muted: primitives.gray50,
        mutedForeground: primitives.gray500,
        accent: primitives.gray50,
        accentForeground: primitives.gray900,
        destructive: primitives.red600,
        destructiveForeground: primitives.white,
        border: primitives.gray100,
        input: primitives.gray450,
        ring: primitives.gray900,
        error: primitives.red600,
        success: primitives.green700,
        warning: primitives.amber700,
        info: primitives.blue700,
        brand: primitives.isenRed
    },
    dark: {
        background: primitives.gray800,
        foreground: primitives.gray150,
        surface: primitives.gray750,
        card: primitives.gray750,
        cardForeground: primitives.gray150,
        popover: primitives.gray750,
        popoverForeground: primitives.gray150,
        primary: primitives.gray100,
        primaryForeground: primitives.gray900,
        secondary: primitives.gray750,
        secondaryForeground: primitives.gray150,
        muted: primitives.gray750,
        mutedForeground: primitives.gray400,
        accent: primitives.gray750,
        accentForeground: primitives.gray150,
        destructive: primitives.red400,
        destructiveForeground: primitives.gray900,
        border: primitives.gray700,
        input: primitives.gray450,
        ring: primitives.gray100,
        error: primitives.red400,
        success: primitives.green400,
        warning: primitives.amber400,
        info: primitives.blue500,
        brand: primitives.isenRed
    }
};

// 3 bis. Couleurs d'accentuation (réglage « Couleur d'accentuation »)
// Remplacent primary, primaryForeground et ring ; « neutral » garde la palette telle quelle.
// Chaque thème a ses propres valeurs : foncées sur fond clair, claires sur fond noir,
// avec un texte lisible posé dessus (contraste vérifié par __tests__/tokens.test.ts).
export const ACCENT_COLORS = [
    "neutral",
    "red",
    "orange",
    "green",
    "teal",
    "blue",
    "indigo",
    "purple",
    "pink"
] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];

export function isAccentColor(value: unknown): value is AccentColor {
    return ACCENT_COLORS.includes(value as AccentColor);
}

type AccentTokens = Pick<
    SemanticColors,
    "primary" | "primaryForeground" | "ring"
>;

function accent(
    light: string,
    dark: string
): Record<ColorSchemeName, AccentTokens> {
    return {
        light: {
            primary: light,
            primaryForeground: primitives.white,
            ring: light
        },
        dark: {
            primary: dark,
            primaryForeground: primitives.gray900,
            ring: dark
        }
    };
}

export const accents: Record<
    Exclude<AccentColor, "neutral">,
    Record<ColorSchemeName, AccentTokens>
> = {
    red: accent(primitives.red600, primitives.red400),
    orange: accent(primitives.orange700, primitives.orange400),
    green: accent(primitives.green700, primitives.green400),
    teal: accent(primitives.teal700, primitives.teal400),
    blue: accent(primitives.blue700, primitives.blue500),
    indigo: accent(primitives.indigo600, primitives.indigo400),
    purple: accent(primitives.purple600, primitives.purple400),
    pink: accent(primitives.pink600, primitives.pink400)
};

// Palette du thème affiché, avec la couleur d'accentuation choisie
export function accentPalette(
    scheme: ColorSchemeName,
    accentColor: AccentColor
): SemanticColors {
    if (accentColor === "neutral") return palettes[scheme];
    return { ...palettes[scheme], ...accents[accentColor][scheme] };
}

// 4. Typographie
// Mona Sans (SIL OFL 1.1), chargée depuis assets/fonts/MonaSans par hooks/useAppFonts.ts.
// Une seule famille : fontWeight sélectionne le fichier statique correspondant.
const fontWeight = {
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
    extrabold: "800"
} as const;

export type FontWeightName = keyof typeof fontWeight;

export type TextVariantToken = {
    fontSize: number;
    lineHeight: number;
    fontWeight: FontWeightName;
    letterSpacing: number;
};

const letterSpacing = { normal: 0, tight: -0.5 } as const;

function variant(
    fontSize: number,
    lineHeight: number,
    weight: FontWeightName,
    spacing: number = letterSpacing.normal
): TextVariantToken {
    return { fontSize, lineHeight, fontWeight: weight, letterSpacing: spacing };
}

export const typography = {
    fontFamily: {
        // Nom de famille enregistré par expo-font ; repli sur la police système si absente
        sans: "MonaSans"
    },
    fontWeight,
    letterSpacing,
    // Tailles en px (points iOS / dp Android), mises à l'échelle par le réglage de taille de texte du système
    variants: {
        caption: variant(12, 16, "regular"),
        small: variant(13, 18, "regular"),
        bodySmall: variant(14, 20, "regular"),
        body: variant(15, 22, "regular"),
        bodyMedium: variant(15, 22, "medium"),
        bodyBold: variant(15, 22, "bold"),
        label: variant(14, 20, "semibold"),
        subtitle: variant(16, 24, "semibold"),
        title: variant(20, 28, "bold"),
        heading: variant(24, 32, "bold"),
        display: variant(32, 40, "extrabold", letterSpacing.tight),
        hero: variant(40, 48, "extrabold", letterSpacing.tight)
    }
} as const;

export type TypographyVariant = keyof typeof typography.variants;

// Style StyleSheet d'une variante : même échelle que <Text variant> (NativeWind)
export function textStyle(variant: TypographyVariant) {
    const v = typography.variants[variant];
    return {
        fontFamily: typography.fontFamily.sans,
        fontSize: v.fontSize,
        lineHeight: v.lineHeight,
        fontWeight: typography.fontWeight[v.fontWeight],
        letterSpacing: v.letterSpacing
    };
}

// 5. Espacements : échelle de 4 unités, identique à l'échelle Tailwind par défaut (p-1 = 4px)
export const spacing = {
    0: 0,
    0.5: 2,
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 20,
    6: 24,
    8: 32,
    10: 40,
    12: 48,
    16: 64
} as const;

// 6. Rayons de bordure (lg = --radius de global.css)
export const radius = {
    none: 0,
    sm: 12,
    md: 14,
    lg: 16,
    full: 9999
} as const;

// 7. Dimensions des composants
export const dimensions = {
    touchTarget: { ios: 44, android: 48 },
    controlHeight: { md: 44, lg: 52 },
    iconButton: 44,
    icon: { sm: 16, md: 20, lg: 24 },
    avatar: { sm: 32, md: 40, lg: 48 },
    borderWidth: { thin: 1, thick: 2 }
} as const;

// 8. Élévation : ombres minimales, la séparation passe d'abord par les bordures fines
export const elevation = {
    none: {
        shadowColor: primitives.black,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0,
        shadowRadius: 0,
        elevation: 0
    },
    sm: {
        shadowColor: primitives.black,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1
    },
    md: {
        shadowColor: primitives.black,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 4
    }
} as const;

// 9. Durées d'animation (ms)
export const duration = {
    instant: 0,
    fast: 150,
    normal: 200,
    slow: 300
} as const;

// 10. Niveaux de z-index
export const zIndex = {
    base: 0,
    dropdown: 10,
    sticky: 20,
    overlay: 30,
    modal: 40,
    toast: 50
} as const;

// 11. Contraintes d'accessibilité (WCAG 2.1 AA, Apple HIG, Material)
export const accessibility = {
    minTextContrast: 4.5,
    minLargeTextContrast: 3,
    minNonTextContrast: 3,
    minTouchTarget: dimensions.touchTarget.ios,
    minFontSize: typography.variants.caption.fontSize
} as const;

export const tokens = {
    primitives,
    palettes,
    typography,
    spacing,
    radius,
    dimensions,
    elevation,
    duration,
    zIndex,
    accessibility
} as const;

export default tokens;
