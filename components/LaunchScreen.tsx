import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import * as SplashScreen from "expo-splash-screen";
import Animated, {
    Easing,
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withTiming
} from "react-native-reanimated";
import { useTheme } from "@/providers/ThemeProvider";
import useLaunchStore from "@/stores/launchStore";
import { Snowfall } from "@/components/Snowfall";
import { SantaHatArt, useFestiveDecorations } from "@/components/SantaHat";
import {
    CAP_BOX,
    CAP_PATH,
    TEXT_BOX,
    TEXT_PATH,
    TOGGLE_BOX,
    TOGGLE_PATH,
    WORDMARK_BOX,
    type Box
} from "@/constants/brandPaths";

// ─── Géométrie ───────────────────────────────────────────────────────────────
// Toutes les mesures partent du repère interne du logo (constants/brandPaths.ts).

// Logo final : largeur à l'écran (dp)
const FINAL_WIDTH = 220;
const K = FINAL_WIDTH / WORDMARK_BOX.width; // dp par unité du logo
const FINAL_HEIGHT = WORDMARK_BOX.height * K;

// Splash natif (app.json) : splash-light.png, 1024 px affiché sur 180 dp et centré.
// Dans ce fichier, le symbole est dessiné avec translate(187, 247.39) scale(2.196).
const NATIVE_DP = 180 / 1024;
const NATIVE_SCALE = 2.195945945945946 * NATIVE_DP; // dp par unité du symbole
const nativeX = (sx: number) =>
    (187 + 2.195945945945946 * sx - 512) * NATIVE_DP;
const nativeY = (sy: number) =>
    (247.3885135135135 + 2.195945945945946 * sy - 512) * NATIVE_DP;

// Passage repère du logo → repère du symbole (mêmes tracés, placés autrement) :
// interrupteur décalé de +40 en y ; toque réduite à 75 % et décalée.
const toggleInSymbol = (x: number, y: number) => [x, y + 40] as const;
const capInSymbol = (x: number, y: number) =>
    [176 + 0.75 * (x - 997), 0.75 * y] as const;

const center = (b: Box) => [b.x + b.width / 2, b.y + b.height / 2] as const;

// Position finale d'une partie (centre, en dp depuis le centre de l'écran)
function finalCenter(b: Box) {
    const [cx, cy] = center(b);
    const [wx, wy] = center(WORDMARK_BOX);
    return [(cx - wx) * K, (cy - wy) * K] as const;
}

// Décalage et échelle de départ pour qu'une partie recouvre exactement le splash natif
function startTransform(
    b: Box,
    toSymbol: typeof toggleInSymbol,
    partScale: number
) {
    const [cx, cy] = center(b);
    const [sx, sy] = toSymbol(cx, cy);
    const [fx, fy] = finalCenter(b);
    return {
        dx: nativeX(sx) - fx,
        dy: nativeY(sy) - fy,
        scale: (NATIVE_SCALE * partScale) / K
    };
}

const TOGGLE_START = startTransform(TOGGLE_BOX, toggleInSymbol, 1);
const CAP_START = startTransform(CAP_BOX, capInSymbol, 0.75);

// Le texte sort de derrière l'interrupteur : sa zone visible commence au centre de
// l'interrupteur, et un fond opaque (forme de l'interrupteur) le masque jusqu'à son bord.
const TOGGLE_CENTER_X = TOGGLE_BOX.x + TOGGLE_BOX.width / 2;
const TEXT_CLIP = {
    position: "absolute" as const,
    left: (TOGGLE_CENTER_X - WORDMARK_BOX.x) * K,
    top: (TEXT_BOX.y - WORDMARK_BOX.y) * K,
    width: (TEXT_BOX.x + TEXT_BOX.width - TOGGLE_CENTER_X) * K,
    height: TEXT_BOX.height * K
};
const TEXT_OFFSET = (TEXT_BOX.x - TOGGLE_CENTER_X) * K; // place finale dans la zone
const TEXT_HIDDEN_X = -(TEXT_OFFSET + TEXT_BOX.width * K); // entièrement caché à gauche
// Silhouette pleine de l'interrupteur (repère du logo), légèrement en retrait du contour
const TOGGLE_BACKING = { x: 1, y: 39, width: 281, height: 159, r: 79.5 };

// Emplacement final d'une partie dans le cadre du logo (dp). Une partie qui rétrécit
// est dessinée à sa taille de départ (m > 1) puis réduite : le tracé reste net.
const frame = (b: Box, m = 1) => ({
    position: "absolute" as const,
    left: (b.x - WORDMARK_BOX.x + (b.width * (1 - m)) / 2) * K,
    top: (b.y - WORDMARK_BOX.y + (b.height * (1 - m)) / 2) * K,
    width: b.width * K * m,
    height: b.height * K * m
});

// ─── Rythme : court (~1,8 s), une seule fois par lancement ──────────────────
const MOVE_MS = 440; // symbole → place finale (interrupteur à gauche, toque sur le « n »)
const TEXT_DELAY_MS = 280; // « Studysen » sort de derrière l'interrupteur, vers la droite
const TEXT_MS = 420;
const HOLD_MS = 700; // logo complet lisible un instant — la neige a le temps de tomber
const EXIT_MS = 280; // fondu vers l'application
const NATIVE_HIDE_FALLBACK_MS = 250; // si le premier rendu tarde
const SAFETY_MS = TEXT_DELAY_MS + TEXT_MS + HOLD_MS + EXIT_MS + 400;

// Couleurs du lancement : celles du démarrage natif (app.json), noir sur blanc
const LAUNCH_BACKGROUND = "#FFFFFF";
const LAUNCH_FOREGROUND = "#000000";

const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

function Part({
    box,
    d,
    color,
    m = 1,
    backing
}: {
    box: Box;
    d: string;
    color: string;
    m?: number;
    backing?: string; // couleur de fond sous la forme (masque le texte qui passe dessous)
}) {
    return (
        <Svg
            width={box.width * K * m}
            height={box.height * K * m}
            viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
        >
            {backing && (
                <Rect
                    x={TOGGLE_BACKING.x}
                    y={TOGGLE_BACKING.y}
                    width={TOGGLE_BACKING.width}
                    height={TOGGLE_BACKING.height}
                    rx={TOGGLE_BACKING.r}
                    fill={backing}
                />
            )}
            <Path d={d} fill={color} fillRule="evenodd" />
        </Svg>
    );
}

// Écran de lancement : reprend le symbole du splash natif et le transforme en logo
// complet. Monté une seule fois par démarrage à froid (le retour depuis l'arrière-plan
// ne remonte pas l'application, donc ne le rejoue pas). Ne bloque jamais les touches.
export function LaunchScreen({ onFinish }: { onFinish?: () => void } = {}) {
    const reduceMotion = useReducedMotion();
    const [visible, setVisible] = useState(true);
    const started = useRef(false);
    // Le démarrage natif est toujours clair (thème par défaut) ; l'animation
    // prend ensuite le thème choisi par l'utilisateur dans l'app
    const { isDark, colors } = useTheme();
    const themeBackground = isDark ? colors.background : LAUNCH_BACKGROUND;
    const themeForeground = isDark ? "#FFFFFF" : LAUNCH_FOREGROUND;
    const snowColor = isDark ? "rgba(255,255,255,0.8)" : "#8FB3D9";
    // Fêtes de fin d'année : neige derrière le logo (sauf animations réduites)
    const festive = useFestiveDecorations() && !reduceMotion;

    const move = useSharedValue(0); // 0 = symbole, 1 = logo
    const reveal = useSharedValue(0); // 0 = texte caché, 1 = texte sorti
    const opacity = useSharedValue(1);

    const start = useCallback(() => {
        if (started.current) return;
        started.current = true;
        SplashScreen.hideAsync().catch(() => {});

        let finished = false;
        const done = () => {
            if (finished) return;
            finished = true;
            setVisible(false);
            // Signale aux écrans en attente (connexion…) qu'ils peuvent entrer
            useLaunchStore.getState().finish();
            onFinish?.();
        };
        // Sécurité : même si une animation est interrompue, l'écran est retiré
        setTimeout(done, SAFETY_MS);
        const fadeOut = (duration: number) =>
            withTiming(0, { duration, easing: EASE_OUT }, (finished) => {
                if (finished) runOnJS(done)();
            });

        if (reduceMotion) {
            // Pas de déplacement : le logo complet s'affiche, puis fondu court
            move.set(1);
            reveal.set(1);
            opacity.set(withDelay(HOLD_MS, fadeOut(150)));
            return;
        }
        move.set(withTiming(1, { duration: MOVE_MS, easing: EASE_IN_OUT }));
        reveal.set(
            withDelay(
                TEXT_DELAY_MS,
                withTiming(1, { duration: TEXT_MS, easing: EASE_OUT })
            )
        );
        opacity.set(
            withDelay(TEXT_DELAY_MS + TEXT_MS + HOLD_MS, fadeOut(EXIT_MS))
        );
    }, [move, reveal, opacity, reduceMotion, onFinish]);

    useEffect(() => {
        // Le premier rendu suffit : les tracés sont vectoriels, rien à décoder
        const raf = requestAnimationFrame(start);
        const timer = setTimeout(start, NATIVE_HIDE_FALLBACK_MS);
        return () => {
            cancelAnimationFrame(raf);
            clearTimeout(timer);
        };
    }, [start]);

    const containerStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
    const toggleStyle = useAnimatedStyle(() => ({
        transform: [
            {
                translateX: interpolate(
                    move.value,
                    [0, 1],
                    [TOGGLE_START.dx, 0]
                )
            },
            {
                translateY: interpolate(
                    move.value,
                    [0, 1],
                    [TOGGLE_START.dy, 0]
                )
            },
            {
                scale: interpolate(
                    move.value,
                    [0, 1],
                    [1, 1 / TOGGLE_START.scale]
                )
            }
        ]
    }));
    const capStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: interpolate(move.value, [0, 1], [CAP_START.dx, 0]) },
            { translateY: interpolate(move.value, [0, 1], [CAP_START.dy, 0]) },
            { scale: interpolate(move.value, [0, 1], [1, 1 / CAP_START.scale]) }
        ]
    }));
    // Calque clair (raccord avec le démarrage natif) qui s'efface pendant le mouvement
    const lightLayerStyle = useAnimatedStyle(() => ({
        opacity: interpolate(move.value, [0, 0.5], [1, 0], "clamp")
    }));
    // Toque → bonnet de Noël (fêtes de fin d'année)
    const capFadeStyle = useAnimatedStyle(() => ({
        opacity: interpolate(move.value, [0, 0.6], [1, 0], "clamp")
    }));
    const hatFadeStyle = useAnimatedStyle(() => ({
        opacity: interpolate(move.value, [0.2, 0.8], [0, 1], "clamp")
    }));
    const textStyle = useAnimatedStyle(() => ({
        transform: [
            {
                translateX: interpolate(
                    reveal.value,
                    [0, 1],
                    [TEXT_HIDDEN_X, 0]
                )
            }
        ]
    }));

    if (!visible) return null;

    // Logo animé (mêmes mouvements quelle que soit la couleur)
    const logo = (foreground: string, background: string) => (
        <View style={{ width: FINAL_WIDTH, height: FINAL_HEIGHT }}>
            {/* Le texte part de derrière l'interrupteur et sort vers la droite */}
            <View style={[TEXT_CLIP, styles.clip]}>
                <Animated.View style={[{ marginLeft: TEXT_OFFSET }, textStyle]}>
                    <Part box={TEXT_BOX} d={TEXT_PATH} color={foreground} />
                </Animated.View>
            </View>
            <Animated.View
                style={[frame(TOGGLE_BOX, TOGGLE_START.scale), toggleStyle]}
            >
                <Part
                    box={TOGGLE_BOX}
                    d={TOGGLE_PATH}
                    color={foreground}
                    m={TOGGLE_START.scale}
                    backing={background}
                />
            </Animated.View>
            <Animated.View style={[frame(CAP_BOX, CAP_START.scale), capStyle]}>
                {/* Toque du splash natif ; pendant les fêtes, elle devient
                un bonnet de Noël en fondu pendant le mouvement */}
                <Animated.View style={festive ? capFadeStyle : undefined}>
                    <Part
                        box={CAP_BOX}
                        d={CAP_PATH}
                        color={foreground}
                        m={CAP_START.scale}
                    />
                </Animated.View>
                {festive && (
                    <Animated.View style={[styles.hat, hatFadeStyle]}>
                        <SantaHatArt
                            width={HAT_HEIGHT * (100 / 90)}
                            height={HAT_HEIGHT}
                        />
                    </Animated.View>
                )}
            </Animated.View>
        </View>
    );

    return (
        <Animated.View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
                StyleSheet.absoluteFill,
                styles.center,
                { backgroundColor: themeBackground },
                containerStyle
            ]}
        >
            {/* Thème choisi par l'utilisateur */}
            {festive && <Snowfall color={snowColor} />}
            {logo(themeForeground, themeBackground)}

            {/* Thème sombre : on part du blanc du démarrage natif, puis fondu
            vers le noir pendant le mouvement du logo (pas de coupure brutale) */}
            {isDark && (
                <Animated.View
                    style={[
                        StyleSheet.absoluteFill,
                        styles.center,
                        { backgroundColor: LAUNCH_BACKGROUND },
                        lightLayerStyle
                    ]}
                >
                    {logo(LAUNCH_FOREGROUND, LAUNCH_BACKGROUND)}
                </Animated.View>
            )}
        </Animated.View>
    );
}

// Bonnet de Noël à la place de la toque : un peu plus haut que la toque,
// centré sur elle (dans le cadre de la toque, dessiné à sa taille de départ)
const HAT_HEIGHT = CAP_BOX.height * K * CAP_START.scale * 1.25;

const styles = StyleSheet.create({
    hat: {
        position: "absolute",
        left:
            (CAP_BOX.width * K * CAP_START.scale - HAT_HEIGHT * (100 / 90)) / 2,
        // Remonté pour que la bordure repose sur le haut du « n » sans le masquer
        top:
            (CAP_BOX.height * K * CAP_START.scale - HAT_HEIGHT) / 2 -
            CAP_BOX.height * K * CAP_START.scale * 0.2
    },
    center: { alignItems: "center", justifyContent: "center", zIndex: 1000 },
    clip: { overflow: "hidden" }
});
