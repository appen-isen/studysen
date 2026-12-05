const { hairlineWidth } = require("nativewind/theme");
// Source unique de la typographie (chargée via jiti par Tailwind si Node ne lit pas le TypeScript)
const { typography } = require("./constants/tokens.ts");

// text-caption, text-body, text-title... : taille, interlignage et espacement des lettres
const fontSize = Object.fromEntries(
    Object.entries(typography.variants).map(([name, v]) => [
        name,
        [
            `${v.fontSize}px`,
            { lineHeight: `${v.lineHeight}px`, letterSpacing: `${v.letterSpacing}px` }
        ]
    ])
);

const semanticColors = {
    background: "rgb(var(--background))",
    foreground: "rgb(var(--foreground))",
    border: "rgb(var(--border))",
    input: "rgb(var(--input))",
    ring: "rgb(var(--ring))",
    surface: "rgb(var(--surface))",
    error: "rgb(var(--error))",
    success: "rgb(var(--success))",
    warning: "rgb(var(--warning))",
    info: "rgb(var(--info))",
    brand: "rgb(var(--brand))"
};

for (const name of [
    "card",
    "popover",
    "primary",
    "secondary",
    "muted",
    "accent",
    "destructive"
]) {
    semanticColors[name] = {
        DEFAULT: `rgb(var(--${name}))`,
        foreground: `rgb(var(--${name}-foreground))`
    };
}

/** @type {import("tailwindcss").Config} */
module.exports = {
    darkMode: "class",
    content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
    // Classes construites dynamiquement par components/ui/text.tsx à partir des tokens
    safelist: Object.keys(fontSize).map((name) => `text-${name}`),
    presets: [require("nativewind/preset")],
    theme: {
        extend: {
            colors: semanticColors,
            fontFamily: { sans: [typography.fontFamily.sans] },
            fontSize,
            borderWidth: { hairline: hairlineWidth() },
            borderRadius: {
                lg: "var(--radius)",
                md: "calc(var(--radius) - 2px)",
                sm: "calc(var(--radius) - 4px)"
            },
            keyframes: {
                "accordion-down": {
                    from: { height: "0" },
                    to: { height: "var(--radix-accordion-content-height)" }
                },
                "accordion-up": {
                    from: { height: "var(--radix-accordion-content-height)" },
                    to: { height: "0" }
                }
            },
            animation: {
                "accordion-down": "accordion-down 0.2s ease-out",
                "accordion-up": "accordion-up 0.2s ease-out"
            }
        }
    },
    future: { hoverOnlyWhenSupported: true },
    plugins: [require("tailwindcss-animate")]
};
