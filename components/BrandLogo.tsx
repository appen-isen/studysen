import { Image, View, type ImageStyle, type StyleProp } from "react-native";
import Svg, { G, Path } from "react-native-svg";
import { SantaHatShapes, useFestiveDecorations } from "@/components/SantaHat";
import { CAP_BOX, TEXT_PATH, TOGGLE_PATH } from "@/constants/brandPaths";
import { useTheme } from "@/providers/ThemeProvider";

// Variantes du kit de marque : "light" = noir (fond clair), "dark" = blanc (fond sombre)
const SOURCES = {
    symbol: {
        light: require("@/assets/branding/symbol-light.png"),
        dark: require("@/assets/branding/symbol-dark.png")
    },
    wordmark: {
        light: require("@/assets/branding/logo-light.png"),
        dark: require("@/assets/branding/logo-dark.png")
    }
} as const;

// Proportions des fichiers source (symbole 600×600 recadré, logo 1600×360)
const RATIOS = { symbol: 1, wordmark: 1600 / 360 } as const;

export type BrandLogoVariant = keyof typeof SOURCES;

type BrandLogoProps = {
    variant?: BrandLogoVariant;
    height: number;
    style?: StyleProp<ImageStyle>;
    // Libellé lu par le lecteur d'écran ; null rend le logo décoratif
    label?: string | null;
};

// Logo Studysen dont la couleur suit le thème affiché
export function BrandLogo({
    variant = "wordmark",
    height,
    style,
    label = "Studysen"
}: BrandLogoProps) {
    const { resolvedTheme } = useTheme();
    const festive = useFestiveDecorations();

    // Fêtes de fin d'année : logo redessiné avec un bonnet de Noël à la place de la toque
    if (variant === "wordmark" && festive) {
        return (
            <View
                style={[{ height, width: height * RATIOS.wordmark }, style]}
                accessible={label !== null}
                accessibilityRole="image"
                accessibilityLabel={label ?? undefined}
            >
                <FestiveWordmark
                    height={height}
                    color={resolvedTheme === "dark" ? "#FFFFFF" : "#000000"}
                />
            </View>
        );
    }

    return (
        <Image
            source={SOURCES[variant][resolvedTheme]}
            style={[{ height, width: height * RATIOS[variant] }, style]}
            resizeMode="contain"
            fadeDuration={0}
            accessible={label !== null}
            accessibilityRole="image"
            accessibilityLabel={label ?? undefined}
        />
    );
}

export { SOURCES as BRAND_SOURCES };

// Placement du logo dans les fichiers 1600 × 360 du kit (logo-light.svg) :
// mêmes proportions et marges que l'image PNG remplacée
const KIT_ORIGIN = { x: 40, y: 39.55094991364422 };
const KIT_SCALE = 1.3126079447322971;

// Bonnet à la place de la toque : même taille et même position qu'au lancement
// (25 % plus haut que la toque, centré sur elle, remonté pour ne pas masquer le « n »)
const capFrame = {
    x: KIT_ORIGIN.x + CAP_BOX.x * KIT_SCALE,
    y: KIT_ORIGIN.y + CAP_BOX.y * KIT_SCALE,
    width: CAP_BOX.width * KIT_SCALE,
    height: CAP_BOX.height * KIT_SCALE
};
const HAT = (() => {
    const height = capFrame.height * 1.25;
    const width = height * (100 / 90);
    return {
        x: capFrame.x + (capFrame.width - width) / 2,
        y: capFrame.y + (capFrame.height - height) / 2 - capFrame.height * 0.2,
        scaleX: width / 100,
        scaleY: height / 90
    };
})();

function FestiveWordmark({ height, color }: { height: number; color: string }) {
    return (
        <Svg
            width={height * RATIOS.wordmark}
            height={height}
            viewBox="0 0 1600 360"
        >
            <G
                fill={color}
                transform={`translate(${KIT_ORIGIN.x} ${KIT_ORIGIN.y}) scale(${KIT_SCALE})`}
            >
                <Path d={TOGGLE_PATH} fillRule="evenodd" />
                <Path d={TEXT_PATH} fillRule="evenodd" />
            </G>
            <G
                transform={`translate(${HAT.x} ${HAT.y}) scale(${HAT.scaleX} ${HAT.scaleY})`}
            >
                <SantaHatShapes />
            </G>
        </Svg>
    );
}
