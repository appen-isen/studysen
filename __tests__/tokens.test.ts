import fs from "fs";
import path from "path";
import {
    accentPalette,
    ACCENT_COLORS,
    accessibility,
    dimensions,
    duration,
    palettes,
    primitives,
    radius,
    spacing,
    typography,
    zIndex,
    type SemanticColors
} from "@/constants/tokens";

const HEX = /^#[0-9A-F]{6}$/;

function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

function hexToChannels(hex: string): string {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
}

const REQUIRED: (keyof SemanticColors)[] = [
    "background",
    "foreground",
    "surface",
    "card",
    "cardForeground",
    "popover",
    "popoverForeground",
    "primary",
    "primaryForeground",
    "secondary",
    "secondaryForeground",
    "muted",
    "mutedForeground",
    "accent",
    "accentForeground",
    "destructive",
    "destructiveForeground",
    "border",
    "input",
    "ring",
    "error",
    "success",
    "warning",
    "info",
    "brand"
];

const schemes = ["light", "dark"] as const;

describe("palettes", () => {
    it("light and dark expose exactly the same semantic tokens", () => {
        expect(Object.keys(palettes.dark).sort()).toEqual(
            Object.keys(palettes.light).sort()
        );
    });

    it.each(schemes)("%s exposes every required semantic token", (scheme) => {
        for (const key of REQUIRED) {
            expect(palettes[scheme][key]).toBeDefined();
        }
    });

    it("uses only uppercase #RRGGBB colors", () => {
        for (const value of Object.values(primitives)) {
            expect(value).toMatch(HEX);
        }
        for (const scheme of schemes) {
            for (const value of Object.values(palettes[scheme])) {
                expect(value).toMatch(HEX);
            }
        }
    });

    it("semantic tokens only reference primitives", () => {
        const allowed = new Set<string>(Object.values(primitives));
        for (const scheme of schemes) {
            for (const value of Object.values(palettes[scheme])) {
                expect(allowed.has(value)).toBe(true);
            }
        }
    });

    it("matches the reference visual values", () => {
        expect(palettes.light).toMatchObject({
            background: "#FFFFFF",
            foreground: "#0F1419",
            primary: "#0F1419",
            mutedForeground: "#536471",
            border: "#EFF3F4"
        });
        expect(palettes.dark).toMatchObject({
            background: "#16181C",
            foreground: "#E7E9EA",
            primary: "#EFF3F4",
            mutedForeground: "#8B98A5",
            border: "#2F3336"
        });
    });
});

describe("contrast (WCAG 2.1 AA)", () => {
    const textPairs: [keyof SemanticColors, keyof SemanticColors][] = [
        ["foreground", "background"],
        ["foreground", "surface"],
        ["mutedForeground", "background"],
        ["mutedForeground", "muted"],
        ["cardForeground", "card"],
        ["popoverForeground", "popover"],
        ["primaryForeground", "primary"],
        ["secondaryForeground", "secondary"],
        ["accentForeground", "accent"],
        ["destructiveForeground", "destructive"],
        ["error", "background"],
        ["success", "background"],
        ["warning", "background"],
        ["warning", "surface"],
        ["info", "background"],
        ["info", "surface"]
    ];
    const nonTextPairs: [keyof SemanticColors, keyof SemanticColors][] = [
        ["primary", "background"],
        ["input", "background"],
        ["ring", "background"],
        ["destructive", "background"],
        ["brand", "background"]
    ];

    for (const scheme of schemes) {
        it.each(textPairs)(`${scheme}: %s on %s is readable text`, (fg, bg) => {
            expect(
                contrast(palettes[scheme][fg], palettes[scheme][bg])
            ).toBeGreaterThanOrEqual(accessibility.minTextContrast);
        });
        it.each(nonTextPairs)(
            `${scheme}: %s on %s is a visible interactive boundary`,
            (fg, bg) => {
                expect(
                    contrast(palettes[scheme][fg], palettes[scheme][bg])
                ).toBeGreaterThanOrEqual(accessibility.minNonTextContrast);
            }
        );
    }
});

describe("accent colors", () => {
    const accentsOnly = ACCENT_COLORS.filter((a) => a !== "neutral");

    it("neutral keeps the reference palette", () => {
        for (const scheme of schemes) {
            expect(accentPalette(scheme, "neutral")).toBe(palettes[scheme]);
        }
    });

    it("only replaces primary, primaryForeground and ring, with primitives", () => {
        const allowed = new Set<string>(Object.values(primitives));
        for (const scheme of schemes) {
            for (const accent of accentsOnly) {
                const colors = accentPalette(scheme, accent);
                const changed = (
                    Object.keys(colors) as (keyof SemanticColors)[]
                ).filter((key) => colors[key] !== palettes[scheme][key]);
                expect(
                    changed.every((key) =>
                        ["primary", "primaryForeground", "ring"].includes(key)
                    )
                ).toBe(true);
                expect(allowed.has(colors.primary)).toBe(true);
            }
        }
    });

    for (const scheme of schemes) {
        it.each(accentsOnly)(`${scheme}: %s stays readable`, (accent) => {
            const colors = accentPalette(scheme, accent);
            // Texte d'un bouton plein
            expect(
                contrast(colors.primaryForeground, colors.primary)
            ).toBeGreaterThanOrEqual(accessibility.minTextContrast);
            // Texte et icônes colorés posés sur le fond (text-primary, onglet actif)
            expect(
                contrast(colors.primary, colors.background)
            ).toBeGreaterThanOrEqual(accessibility.minTextContrast);
        });
    }
});

describe("scales", () => {
    function expectIncreasing(values: number[]) {
        for (let i = 1; i < values.length; i++) {
            expect(values[i]).toBeGreaterThan(values[i - 1]);
        }
    }

    it("spacing is monotonic and follows the 4-unit Tailwind scale", () => {
        const entries = Object.entries(spacing)
            .map(([k, v]) => [Number(k), v] as const)
            .sort((a, b) => a[0] - b[0]);
        expectIncreasing(entries.map(([, v]) => v));
        for (const [step, px] of entries) {
            expect(px).toBe(step * 4);
        }
    });

    it("radius, durations and z-index are monotonic", () => {
        expectIncreasing(Object.values(radius));
        expectIncreasing(Object.values(duration));
        expectIncreasing(Object.values(zIndex));
    });

    it("line heights leave room for accents (at least 1.2x the size)", () => {
        for (const v of Object.values(typography.variants)) {
            expect(v.lineHeight).toBeGreaterThanOrEqual(v.fontSize * 1.2);
        }
    });

    it("no font size is below the accessibility minimum", () => {
        for (const v of Object.values(typography.variants)) {
            expect(v.fontSize).toBeGreaterThanOrEqual(accessibility.minFontSize);
        }
    });
});

describe("touch targets", () => {
    it("meets platform minimums (44pt iOS, 48dp Android)", () => {
        expect(dimensions.touchTarget.ios).toBeGreaterThanOrEqual(44);
        expect(dimensions.touchTarget.android).toBeGreaterThanOrEqual(48);
    });

    it("interactive dimensions are at least the minimum touch target", () => {
        const interactive = [
            dimensions.iconButton,
            ...Object.values(dimensions.controlHeight)
        ];
        for (const size of interactive) {
            expect(size).toBeGreaterThanOrEqual(accessibility.minTouchTarget);
        }
    });
});

describe("global.css mirrors the tokens", () => {
    const css = fs.readFileSync(
        path.join(__dirname, "..", "global.css"),
        "utf8"
    );

    function parseBlock(selector: string): Record<string, string> {
        const start = css.indexOf(`${selector} {`);
        expect(start).toBeGreaterThan(-1);
        const body = css.slice(start, css.indexOf("}", start));
        const vars: Record<string, string> = {};
        for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
            vars[m[1]] = m[2].trim();
        }
        return vars;
    }

    const root = parseBlock(":root");
    const dark = { ...root, ...parseBlock(".dark:root") };

    function resolve(vars: Record<string, string>, name: string): string {
        const value = vars[name];
        const ref = value?.match(/^var\(--([\w-]+)\)$/);
        return ref ? resolve(vars, ref[1]) : value;
    }

    const kebab = (key: string) =>
        key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

    it.each([
        ["light", root],
        ["dark", dark]
    ] as const)("%s CSS variables equal the token values", (scheme, vars) => {
        for (const [key, hex] of Object.entries(palettes[scheme])) {
            expect([key, resolve(vars, kebab(key))]).toEqual([
                key,
                hexToChannels(hex)
            ]);
        }
    });

    it("--radius equals radius.lg", () => {
        expect(root.radius).toBe(`${radius.lg / 16}rem`);
    });
});
