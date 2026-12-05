import { useEffect } from "react";
import {
    AccessibilityInfo,
    Animated,
    Easing,
    useAnimatedValue,
    View
} from "react-native";
import Svg, {
    Circle,
    Defs,
    LinearGradient,
    Path,
    RadialGradient,
    Rect,
    Stop
} from "react-native-svg";
import useSettingsStore from "@/stores/settingsStore";
import { isFestiveSeason } from "@/utils/season";

// Couleurs fixes : un bonnet de Noël reste rouge et blanc dans les deux thèmes
const RED = "#D62839";
const RED_SHADE = "#A81D2C";
const WHITE = "#FFFFFF";
// Contour de la fourrure assez marqué pour rester visible sur fond blanc
const FUR_EDGE = "#C5CCD4";

// Décorations visibles : saison des fêtes et réglage « Décorations de saison »
export function useFestiveDecorations(): boolean {
    const enabled = useSettingsStore(
        (state) => state.settings.seasonalDecorations
    );
    return enabled && isFestiveSeason();
}

// Bonnet de Noël réaliste posé sur un avatar rond de taille `size` : la
// fourrure suit la courbe du cercle, le velours a du relief, le pompon est duveteux.
// Il se balance trois fois à l'apparition puis s'arrête (pas d'animation
// permanente), et reste immobile si l'utilisateur réduit les animations.
export function SantaHat({ size }: { size: number }) {
    // Animated de React Native (pilote natif) : aucun calcul par image côté JS
    const sway = useAnimatedValue(0);

    useEffect(() => {
        let animation: Animated.CompositeAnimation | null = null;
        let cancelled = false;
        const swing = (toValue: number, duration: number) =>
            Animated.timing(sway, {
                toValue,
                duration,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true
            });
        AccessibilityInfo.isReduceMotionEnabled()
            .then((reduced) => {
                if (cancelled || reduced) return;
                animation = Animated.loop(
                    Animated.sequence([
                        swing(1, 450),
                        swing(-1, 900),
                        swing(0, 450)
                    ]),
                    { iterations: 3 }
                );
                animation.start();
            })
            .catch(() => {});
        return () => {
            cancelled = true;
            animation?.stop();
        };
    }, [sway]);

    // Repère du dessin : avatar de rayon 50 centré en (70, 105), zone 150 × 125
    // (y de -5 à 120). Le bonnet pivote autour du centre de l'avatar : il se
    // balance sans jamais décoller de la tête.
    const unit = size / 100;
    const width = 150 * unit;
    const height = 125 * unit;
    const rotate = sway.interpolate({
        inputRange: [-1, 1],
        outputRange: ["9deg", "15deg"]
    });

    return (
        <View
            testID="santa-hat"
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
                position: "absolute",
                left: size / 2 - HAT_CENTER.x * unit,
                top: size / 2 - (HAT_CENTER.y + 5) * unit,
                width,
                height
            }}
        >
            <Animated.View
                style={{
                    width,
                    height,
                    transformOrigin: `${(HAT_CENTER.x / 150) * 100}% ${((HAT_CENTER.y + 5) / 125) * 100}%`,
                    transform: [{ rotate }]
                }}
            >
                <Svg width={width} height={height} viewBox="0 -5 150 125">
                    <Defs>
                        <LinearGradient id="velvet" x1="0" y1="0" x2="1" y2="1">
                            <Stop offset="0" stopColor="#F04452" />
                            <Stop offset="0.55" stopColor="#D21F33" />
                            <Stop offset="1" stopColor="#8E1424" />
                        </LinearGradient>
                        <LinearGradient id="fold" x1="0" y1="0" x2="1" y2="0">
                            <Stop offset="0" stopColor="#7A0F1E" />
                            <Stop offset="1" stopColor="#B81A2D" />
                        </LinearGradient>
                        <RadialGradient id="fur" cx="0.45" cy="0.35" r="0.75">
                            <Stop offset="0" stopColor="#FFFFFF" />
                            <Stop offset="0.7" stopColor="#F4F5F7" />
                            <Stop offset="1" stopColor="#D5DAE0" />
                        </RadialGradient>
                        <RadialGradient id="pompom" cx="0.38" cy="0.32" r="0.7">
                            <Stop offset="0" stopColor="#FFFFFF" />
                            <Stop offset="0.75" stopColor="#F1F3F5" />
                            <Stop offset="1" stopColor="#CED4DB" />
                        </RadialGradient>
                    </Defs>
                    {/* Velours, pointe qui retombe, et l'intérieur du pli */}
                    <Path d={REALISTIC.cone} fill="url(#velvet)" />
                    <Path d={REALISTIC.fold} fill="url(#fold)" />
                    {/* Fourrure en arc : épouse le haut du cercle de l'avatar */}
                    <Path
                        d={REALISTIC.band}
                        fill="url(#fur)"
                        stroke={FUR_EDGE}
                        strokeWidth={0.8}
                    />
                    <Path
                        d={REALISTIC.pompom}
                        fill="url(#pompom)"
                        stroke={FUR_EDGE}
                        strokeWidth={0.8}
                    />
                </Svg>
            </Animated.View>
        </View>
    );
}

// ─── Bonnet réaliste de l'avatar : formes calculées une fois ────────────────

const HAT_CENTER = { x: 70, y: 105 }; // centre de l'avatar dans le repère du dessin

// Point à distance r du centre, à `deg` degrés du haut (sens horaire)
function polar(r: number, deg: number): [number, number] {
    const t = (deg * Math.PI) / 180;
    return [HAT_CENTER.x + r * Math.sin(t), HAT_CENTER.y - r * Math.cos(t)];
}

// Contour lissé passant par une suite de points (courbes par les milieux)
function smoothClosed(points: [number, number][]): string {
    const mid = (a: [number, number], b: [number, number]) =>
        `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
    let d = `M${mid(points[0], points[points.length - 1])}`;
    points.forEach((point, index) => {
        const next = points[(index + 1) % points.length];
        d += ` Q${point[0].toFixed(1)} ${point[1].toFixed(1)} ${mid(point, next)}`;
    });
    return `${d} Z`;
}

// Bande de fourrure en arc (bords duveteux) entre deux rayons
function furBand(
    rIn: number,
    rOut: number,
    from: number,
    to: number,
    steps = 22
) {
    const points: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
        const deg = from + ((to - from) * i) / steps;
        const bump = 2.6 * (0.6 + 0.4 * Math.sin(i * 2.3)) * (i % 2 ? 1 : 0.35);
        points.push(polar(rOut + bump, deg));
    }
    for (let j = 1; j <= 3; j++) {
        const r = rOut + ((rIn - rOut) * j) / 4;
        points.push(polar(r, to + 3.2 * Math.sin((j * Math.PI) / 4) + 1.5));
    }
    for (let i = steps; i >= 0; i--) {
        const deg = from + ((to - from) * i) / steps;
        points.push(polar(rIn - 2.1 * (i % 2 === 0 ? 1 : 0.3), deg));
    }
    for (let j = 1; j <= 3; j++) {
        const r = rIn + ((rOut - rIn) * j) / 4;
        points.push(polar(r, from - 3.2 * Math.sin((j * Math.PI) / 4) - 1.5));
    }
    return smoothClosed(points);
}

// Pompon duveteux
function fluffBall(cx: number, cy: number, r: number, steps = 18) {
    const points: [number, number][] = [];
    for (let i = 0; i < steps; i++) {
        const t = (2 * Math.PI * i) / steps;
        const rr = r + (i % 2 === 0 ? 1.2 : -0.4);
        points.push([cx + rr * Math.cos(t), cy + rr * Math.sin(t)]);
    }
    return smoothClosed(points);
}

const REALISTIC = (() => {
    const [lx, ly] = polar(53, -44);
    const [rx, ry] = polar(53, 44);
    return {
        cone: `M${lx.toFixed(1)} ${ly.toFixed(1)} C${(lx + 2).toFixed(1)} 40 50 16 80 9 C99 5 115 12 121 30 C111 24 100 25 95 31 C103 44 ${(rx + 1).toFixed(1)} 56 ${rx.toFixed(1)} ${ry.toFixed(1)} Z`,
        fold: "M95 31 C100 26 110 24 121 30 C114 18 100 12 88 14 C93 18 95 24 95 31 Z",
        band: furBand(46, 60, -56, 56),
        pompom: fluffBall(120, 33, 9.5)
    };
})();

// Dessin du bonnet seul (proportions 100 × 90), réutilisé au lancement
export function SantaHatArt({
    width,
    height
}: {
    width: number;
    height: number;
}) {
    return (
        <Svg width={width} height={height} viewBox="0 0 100 90">
            <SantaHatShapes />
        </Svg>
    );
}

// Formes du bonnet dans un repère de 100 × 90 (à placer dans un <Svg> ou un <G>)
export function SantaHatShapes() {
    return (
        <>
            {/* Corps du bonnet, pointe retombant vers la droite */}
            <Path
                d="M14 70 C18 40 36 14 64 10 C80 8 92 18 93 34 C86 27 76 26 70 32 C78 44 84 56 88 70 Z"
                fill={RED}
            />
            {/* Ombre du pli */}
            <Path
                d="M14 70 C18 44 30 24 46 15 C36 30 30 50 30 70 Z"
                fill={RED_SHADE}
            />
            {/* Pompon */}
            <Circle
                cx={92}
                cy={38}
                r={8}
                fill={WHITE}
                stroke={FUR_EDGE}
                strokeWidth={1.5}
            />
            {/* Bordure en fourrure */}
            <Rect
                x={4}
                y={64}
                width={92}
                height={20}
                rx={10}
                fill={WHITE}
                stroke={FUR_EDGE}
                strokeWidth={1.5}
            />
        </>
    );
}
