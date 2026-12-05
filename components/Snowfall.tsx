import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Line } from "react-native-svg";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming
} from "react-native-reanimated";

const FLAKES = 14;

// Pseudo-aléatoire stable (même chute à chaque lancement, rien de calculé au rendu)
function seeded(index: number, salt: number): number {
    const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
}

// Flocon à six branches
function FlakeShape({ size, color }: { size: number; color: string }) {
    const c = size / 2;
    const r = size / 2 - 1;
    return (
        <Svg width={size} height={size}>
            {[0, 60, 120].map((angle) => {
                const rad = (angle * Math.PI) / 180;
                const dx = Math.cos(rad) * r;
                const dy = Math.sin(rad) * r;
                return (
                    <Line
                        key={angle}
                        x1={c - dx}
                        y1={c - dy}
                        x2={c + dx}
                        y2={c + dy}
                        stroke={color}
                        strokeWidth={1.6}
                        strokeLinecap="round"
                    />
                );
            })}
        </Svg>
    );
}

function Flake({
    index,
    width,
    height,
    color
}: {
    index: number;
    width: number;
    height: number;
    color: string;
}) {
    const size = 8 + seeded(index, 1) * 10;
    const x = seeded(index, 2) * width;
    const drift = (seeded(index, 3) - 0.5) * 60;
    const delay = seeded(index, 4) * 300;
    const duration = 1600 + seeded(index, 5) * 900;
    const progress = useSharedValue(0);

    useEffect(() => {
        progress.set(
            withDelay(delay, withTiming(1, { duration, easing: Easing.linear }))
        );
    }, [progress, delay, duration]);

    // Départ au-dessus de l'écran, déjà réparti sur la hauteur pour que la neige
    // soit visible pendant la courte animation de lancement
    const startY = -size - seeded(index, 6) * height * 0.6;
    const style = useAnimatedStyle(() => ({
        transform: [
            { translateX: x + drift * progress.value },
            { translateY: startY + (height + size) * progress.value },
            { rotate: `${progress.value * 120}deg` }
        ]
    }));

    return (
        <Animated.View style={[styles.flake, style]}>
            <FlakeShape size={size} color={color} />
        </Animated.View>
    );
}

// Quelques flocons qui tombent (décor des fêtes, derrière le contenu)
export function Snowfall({ color }: { color: string }) {
    const { width, height } = useWindowDimensions();
    return (
        <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={StyleSheet.absoluteFill}
        >
            {Array.from({ length: FLAKES }, (_, index) => (
                <Flake
                    key={index}
                    index={index}
                    width={width}
                    height={height}
                    color={color}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    flake: { position: "absolute", top: 0, left: 0 }
});
