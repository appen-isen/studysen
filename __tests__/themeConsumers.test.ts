jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import Colors, { Dark, Light } from "@/constants/Colors";
import { Card, getCardStyle } from "@/constants/Styles";
import { dimensions, palettes, radius } from "@/constants/tokens";
import { NAV_THEME, THEME } from "@/lib/theme";
import { getWidgetColors } from "@/widgets/android/theme";

// Clés historiques lues par les écrans via useColors()
const LEGACY_KEYS = [
    "background",
    "foreground",
    "surface",
    "primary",
    "primaryForeground",
    "muted",
    "border",
    "error",
    "success",
    "black",
    "darkGray",
    "gray",
    "lightGray",
    "light",
    "white",
    "card",
    "contrast",
    "hexWithOpacity"
] as const;

describe("constants/Colors (useColors consumers)", () => {
    it.each([
        ["light", Light],
        ["dark", Dark]
    ] as const)("%s palette keeps every legacy key", (scheme, palette) => {
        for (const key of LEGACY_KEYS) {
            expect(palette[key]).toBeDefined();
        }
        const t = palettes[scheme];
        expect(palette).toMatchObject({
            background: t.background,
            foreground: t.foreground,
            primary: t.primary,
            primaryForeground: t.primaryForeground,
            muted: t.mutedForeground,
            black: t.foreground,
            gray: t.mutedForeground,
            lightGray: t.border,
            light: t.surface,
            card: t.card
        });
    });

    it("default export stays the light palette", () => {
        expect(Colors).toBe(Light);
    });

    it("hexWithOpacity still appends an alpha channel", () => {
        expect(Light.hexWithOpacity("#0F1419", 0.1)).toBe("#0F14191a");
    });
});

describe("constants/Styles", () => {
    it("card style reads tokens", () => {
        // Carte de la refonte : fond de l'écran + bordure fine
        expect(getCardStyle(Dark)).toEqual({
            backgroundColor: palettes.dark.background,
            borderWidth: dimensions.borderWidth.thin,
            borderColor: palettes.dark.border,
            borderRadius: radius.lg
        });
        expect(Card.backgroundColor).toBe(palettes.light.background);
    });
});

describe("lib/theme (React Native Reusables and navigation)", () => {
    it.each(["light", "dark"] as const)(
        "%s THEME equals the semantic palette",
        (scheme) => {
            expect(THEME[scheme]).toEqual({
                ...palettes[scheme],
                radius: "1rem"
            });
        }
    );

    it("navigation themes use the same tokens", () => {
        expect(NAV_THEME.light.dark).toBe(false);
        expect(NAV_THEME.dark.dark).toBe(true);
        expect(NAV_THEME.dark.colors).toMatchObject({
            background: palettes.dark.background,
            text: palettes.dark.foreground,
            border: palettes.dark.border,
            primary: palettes.dark.primary
        });
    });
});

describe("tailwind.config.js (NativeWind)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require("../tailwind.config.js");
    const colors = config.theme.extend.colors;

    it("maps every semantic token to its CSS variable", () => {
        const kebab = (key: string) =>
            key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
        for (const key of Object.keys(palettes.light)) {
            const [base, sub] = kebab(key).split(/-(?=foreground$)/);
            const entry = colors[base];
            const value =
                typeof entry === "string"
                    ? entry
                    : sub
                      ? entry?.foreground
                      : entry?.DEFAULT;
            expect([key, value]).toEqual([key, `rgb(var(--${kebab(key)}))`]);
        }
    });
});

describe("Android widgets", () => {
    it("derive their colors from the tokens", () => {
        expect(getWidgetColors("dark")).toEqual({
            background: palettes.dark.card,
            textPrimary: palettes.dark.foreground,
            textSecondary: palettes.dark.mutedForeground
        });
        expect(getWidgetColors("light").background).toBe(palettes.light.card);
    });
});
