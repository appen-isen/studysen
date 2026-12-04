const { hairlineWidth } = require("nativewind/theme");

const semanticColors = {
    background: "hsl(var(--background))",
    foreground: "hsl(var(--foreground))",
    border: "hsl(var(--border))",
    input: "hsl(var(--input))",
    ring: "hsl(var(--ring))"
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
        DEFAULT: `hsl(var(--${name}))`,
        foreground: `hsl(var(--${name}-foreground))`
    };
}

/** @type {import("tailwindcss").Config} */
module.exports = {
    darkMode: "class",
    content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
    presets: [require("nativewind/preset")],
    theme: {
        extend: {
            colors: semanticColors,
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
