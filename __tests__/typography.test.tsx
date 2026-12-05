import { Bold, Text as LegacyText } from "@/components/Texts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Text,
    TextClassContext,
    textClassName,
    type TextTone
} from "@/components/ui/text";
import { monaSansFamily, monaSansFontFaces } from "@/constants/fonts";
import {
    accessibility,
    palettes,
    typography,
    type TypographyVariant
} from "@/constants/tokens";
import { useAppFonts } from "@/hooks/useAppFonts";
import { cn } from "@/lib/utils";
import { ThemeProvider, useTheme } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { isLoaded } from "expo-font";
import fs from "fs";
import path from "path";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));

// Seule frontière simulée : le module natif d'expo-font (ExpoFontLoader)
const mockLoadFontFamilyAsync = jest.fn((..._args: unknown[]) => Promise.resolve());
jest.mock("../node_modules/expo-font/build/ExpoFontLoader", () => ({
    __esModule: true,
    default: {
        getLoadedFonts: () => [],
        loadAsync: jest.fn(() => Promise.resolve()),
        loadFontFamilyAsync: (...args: unknown[]) => mockLoadFontFamilyAsync(...args)
    }
}));

const SCALE: Record<TypographyVariant, [number, number, string]> = {
    caption: [12, 16, "400"],
    small: [13, 18, "400"],
    bodySmall: [14, 20, "400"],
    body: [15, 22, "400"],
    bodyMedium: [15, 22, "500"],
    bodyBold: [15, 22, "700"],
    label: [14, 20, "600"],
    subtitle: [16, 24, "600"],
    title: [20, 28, "700"],
    heading: [24, 32, "700"],
    display: [32, 40, "800"],
    hero: [40, 48, "800"]
};
const VARIANTS = Object.keys(SCALE) as TypographyVariant[];
const WEIGHT_CLASS: Record<string, string> = {
    "400": "font-normal",
    "500": "font-medium",
    "600": "font-semibold",
    "700": "font-bold",
    "800": "font-extrabold"
};
const classes = (className: string) => className.split(/\s+/).filter(Boolean);

describe("1. typography tokens", () => {
    it.each(VARIANTS)("%s matches the specified scale", (name) => {
        const [fontSize, lineHeight, weight] = SCALE[name];
        const token = typography.variants[name];
        expect(token.fontSize).toBe(fontSize);
        expect(token.lineHeight).toBe(lineHeight);
        expect(typography.fontWeight[token.fontWeight]).toBe(weight);
        expect(typeof token.letterSpacing).toBe("number");
    });

    it("defines exactly the 12 specified variants", () => {
        expect(Object.keys(typography.variants).sort()).toEqual([...VARIANTS].sort());
    });

    it("is consumed by the NativeWind config (single source)", () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const config = require("../tailwind.config.js");
        expect(config.theme.extend.fontFamily.sans).toEqual([typography.fontFamily.sans]);
        for (const name of VARIANTS) {
            const v = typography.variants[name];
            expect(config.theme.extend.fontSize[name]).toEqual([
                `${v.fontSize}px`,
                { lineHeight: `${v.lineHeight}px`, letterSpacing: `${v.letterSpacing}px` }
            ]);
            expect(config.safelist).toContain(`text-${name}`);
        }
    });
});

describe("2-3. font family mapping and weights", () => {
    it("supports exactly the five specified weights", () => {
        expect(Object.values(typography.fontWeight)).toEqual(["400", "500", "600", "700", "800"]);
    });

    it("maps every weight to one bundled static Mona Sans file", () => {
        expect(Object.keys(monaSansFontFaces).sort()).toEqual(["400", "500", "600", "700", "800"]);
        const names = ["Regular", "Medium", "SemiBold", "Bold", "ExtraBold"];
        for (const name of names) {
            const file = path.join(__dirname, "..", "assets/fonts/MonaSans", `MonaSans-${name}.ttf`);
            expect(fs.statSync(file).size).toBeGreaterThan(100_000);
        }
        expect(
            fs.existsSync(path.join(__dirname, "..", "assets/fonts/MonaSans/OFL.txt"))
        ).toBe(true);
    });

    it("registers one family whose faces cover every variant weight", () => {
        expect(monaSansFamily.fontFamily).toBe(typography.fontFamily.sans);
        const weights = monaSansFamily.fontDefinitions.map((face) => String(face.weight));
        for (const v of Object.values(typography.variants)) {
            expect(weights).toContain(typography.fontWeight[v.fontWeight]);
        }
    });
});

describe("4. variant resolution", () => {
    it.each(VARIANTS)("%s resolves to its size and weight classes", (variant) => {
        const result = classes(textClassName({ variant }));
        expect(result).toContain(`text-${variant}`);
        expect(result).toContain(WEIGHT_CLASS[SCALE[variant][2]]);
        expect(result).toContain("font-sans");
        // une seule taille et un seul poids après fusion
        expect(result.filter((c) => /^text-(caption|small|body|label|subtitle|title|heading|display|hero|xs|sm|base|lg|xl|\dxl)/.test(c))).toHaveLength(1);
        expect(result.filter((c) => /^font-(normal|medium|semibold|bold|extrabold)$/.test(c))).toHaveLength(1);
    });

    it("keeps the legacy React Native Reusables variants", () => {
        expect(classes(textClassName({ variant: "h1" }))).toEqual(
            expect.arrayContaining(["text-4xl", "font-extrabold", "text-center"])
        );
        expect(classes(textClassName({ variant: "muted" }))).toEqual(
            expect.arrayContaining(["text-sm", "text-muted-foreground"])
        );
        expect(classes(textClassName({ variant: "muted" }))).not.toContain("text-foreground");
    });
});

describe("5. tone resolution", () => {
    const TONES: [TextTone, string | null][] = [
        ["default", "text-foreground"],
        ["muted", "text-muted-foreground"],
        ["primary", "text-primary"],
        ["destructive", "text-destructive"],
        ["success", "text-success"],
        ["warning", "text-warning"],
        ["info", "text-info"],
        ["inherit", null]
    ];

    it.each(TONES)("%s tone sets %s", (tone, expected) => {
        const result = classes(textClassName({ variant: "body", tone }));
        const colors = result.filter((c) => /^text-(foreground|muted-foreground|primary|destructive|success|warning|info)$/.test(c));
        expect(colors).toEqual(expected ? [expected] : []);
        expect(result).toContain("text-body");
    });

    it("every tone maps to a semantic token in both themes", () => {
        for (const token of ["foreground", "mutedForeground", "primary", "destructive", "success", "warning", "info"] as const) {
            expect(palettes.light[token]).toMatch(/^#/);
            expect(palettes.dark[token]).toMatch(/^#/);
        }
    });
});

describe("6-8, 14. Text component", () => {
    it("6. renders body text in Mona Sans and the foreground color by default", async () => {
        await render(<Text testID="t">Bonjour</Text>);
        const result = classes(screen.getByTestId("t").props.className);
        expect(result).toEqual(expect.arrayContaining(["font-sans", "text-body", "font-normal", "text-foreground"]));
        expect(screen.getByTestId("t").props.role).toBeUndefined();
    });

    it("7. forwards native Text props", async () => {
        const onPress = jest.fn();
        await render(
            <Text
                testID="t"
                numberOfLines={2}
                ellipsizeMode="tail"
                selectable
                onPress={onPress}
                maxFontSizeMultiplier={2}
            >
                Texte long
            </Text>
        );
        const el = screen.getByTestId("t");
        expect(el.props).toMatchObject({ numberOfLines: 2, ellipsizeMode: "tail", selectable: true, maxFontSizeMultiplier: 2 });
        expect(el.props.onPress).toBe(onPress);
    });

    it("8. lets className override size and color without dropping either", async () => {
        await render(<Text testID="t" variant="body" className="text-title text-destructive mt-2">Erreur</Text>);
        const result = classes(screen.getByTestId("t").props.className);
        expect(result).toEqual(expect.arrayContaining(["text-title", "text-destructive", "mt-2", "font-sans"]));
        expect(result).not.toContain("text-body");
        expect(result).not.toContain("text-foreground");
    });

    it("8. cn() treats typography sizes and colors as separate groups", () => {
        expect(cn("text-body text-foreground")).toBe("text-body text-foreground");
        expect(cn("text-body", "text-caption")).toBe("text-caption");
        expect(cn("text-sm", "text-hero")).toBe("text-hero");
    });

    it("14. marks heading variants as headings and preserves accessibility props", async () => {
        for (const variant of ["title", "heading", "display", "hero"] as const) {
            await render(<Text testID={variant} variant={variant}>Titre</Text>);
            expect(screen.getByTestId(variant).props.role).toBe("heading");
        }
        await render(
            <Text testID="t" variant="body" accessibilityLabel="Note : 15,5 sur 20" accessibilityHint="Détail" accessibilityRole="text">
                15,5/20
            </Text>
        );
        const el = screen.getByTestId("t");
        expect(el.props).toMatchObject({ accessibilityLabel: "Note : 15,5 sur 20", accessibilityHint: "Détail", accessibilityRole: "text" });
        expect(el.props.allowFontScaling).not.toBe(false);
    });

    it("renders French accents, numbers and punctuation unchanged", async () => {
        const sample = "Élève · Mathématiques : 15,5/20 — « très bien » ! Œuvre, ça, où, 2025-2026";
        await render(<Text>{sample}</Text>);
        expect(screen.getByText(sample)).toBeTruthy();
    });
});

describe("10. foreground inheritance", () => {
    it("uses the inherited class instead of the default foreground", () => {
        const result = classes(textClassName({ inheritedClassName: "text-primary-foreground text-sm" }));
        expect(result).toContain("text-primary-foreground");
        expect(result).toContain("text-sm");
        expect(result).not.toContain("text-foreground");
        expect(result).not.toContain("text-body");
    });

    it("an explicit tone wins over the inherited color", () => {
        const result = classes(textClassName({ tone: "warning", inheritedClassName: "text-primary-foreground" }));
        expect(result).toContain("text-warning");
        expect(result).not.toContain("text-primary-foreground");
    });

    it("reads the context provided by Button and Badge", async () => {
        await render(
            <>
                <Button><Text testID="button">Valider</Text></Button>
                <Button variant="outline"><Text testID="outline">Annuler</Text></Button>
                <Badge variant="secondary"><Text testID="badge">Nouveau</Text></Badge>
                <TextClassContext.Provider value="text-destructive-foreground">
                    <Text testID="custom">Supprimer</Text>
                </TextClassContext.Provider>
            </>
        );
        expect(classes(screen.getByTestId("button").props.className)).toContain("text-primary-foreground");
        expect(classes(screen.getByTestId("button").props.className)).not.toContain("text-foreground");
        expect(classes(screen.getByTestId("badge").props.className)).toContain("text-secondary-foreground");
        expect(classes(screen.getByTestId("custom").props.className)).toContain("text-destructive-foreground");
        expect(classes(screen.getByTestId("outline").props.className)).toContain("font-sans");
    });
});

describe("9, 13. theme synchronization and legacy components", () => {
    const initialState = useSettingsStore.getState();
    beforeEach(() => useSettingsStore.setState({ ...initialState, isLoaded: true }, true));

    it("legacy Text and Bold use Mona Sans and follow the theme", async () => {
        let setTheme: (t: "light" | "dark") => void = () => {};
        function Screen() {
            setTheme = useTheme().setTheme;
            return (
                <>
                    <LegacyText testID="legacy">Planning</LegacyText>
                    <Bold testID="bold">Cours</Bold>
                    <Text testID="ds" tone="muted">Salle B204</Text>
                </>
            );
        }
        await render(<ThemeProvider><Screen /></ThemeProvider>);
        expect(screen.getByTestId("legacy")).toHaveStyle({ color: palettes.light.foreground });
        expect(screen.getByTestId("bold")).toHaveStyle({ color: palettes.light.foreground });
        expect(screen.getByTestId("legacy")).toHaveStyle({
            fontFamily: typography.fontFamily.sans
        });
        // La graisse choisit le fichier Mona Sans correspondant
        expect(screen.getByTestId("bold")).toHaveStyle({
            fontFamily: typography.fontFamily.sans,
            fontWeight: "700"
        });

        await act(() => setTheme("dark"));
        expect(screen.getByTestId("legacy")).toHaveStyle({ color: palettes.dark.foreground });
        expect(screen.getByTestId("bold")).toHaveStyle({ color: palettes.dark.foreground });
        // Le Text du design system utilise des classes sémantiques : la couleur suit les variables CSS du thème
        expect(classes(screen.getByTestId("ds").props.className)).toContain("text-muted-foreground");
    });
});

describe("11. font loading", () => {
    it("loads all five bundled weights under one family and reports ready", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const { result } = await renderHook(() => useAppFonts());
        await waitFor(() => expect(result.current).toBe(true));

        expect(warn).not.toHaveBeenCalled();
        expect(isLoaded(typography.fontFamily.sans)).toBe(true);
        expect(isLoaded("FontAwesome")).toBe(true);
        const [family, faces] = mockLoadFontFamilyAsync.mock.calls[0] as [string, { weight: number }[]];
        expect(family).toBe("MonaSans");
        expect(faces.map((f) => f.weight)).toEqual([400, 500, 600, 700, 800]);
        warn.mockRestore();
    });

    it("loads the fonts only once", async () => {
        const calls = mockLoadFontFamilyAsync.mock.calls.length;
        const { result } = await renderHook(() => useAppFonts());
        expect(result.current).toBe(true);
        expect(mockLoadFontFamilyAsync.mock.calls.length).toBe(calls);
    });

    it("never goes below the minimum readable size", () => {
        for (const v of Object.values(typography.variants)) {
            expect(v.fontSize).toBeGreaterThanOrEqual(accessibility.minFontSize);
        }
    });
});
