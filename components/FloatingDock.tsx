import { AnimatedPressable } from "@/components/Buttons";
import { duration } from "@/constants/tokens";
import { useTheme } from "@/providers/ThemeProvider";
import useDockStore from "@/stores/dockStore";
import type { BottomTabBarProps } from "expo-router/tabs";
import { createContext, useContext, useEffect, useState } from "react";
import {
    AccessibilityInfo,
    Animated,
    Easing,
    StyleSheet,
    useAnimatedValue,
    View,
    type StyleProp,
    type ViewStyle
} from "react-native";

// Hauteur du dock hors zone de sécurité (icônes seules, comme X)
export const DOCK_HEIGHT = 56;

// Espace à réserver sous le contenu d'un onglet pour qu'il ne passe pas sous le dock.
// Vaut 0 hors des onglets (écrans de réglages, connexion...).
export const DockSpaceContext = createContext(0);

export function useDockSpace() {
    return useContext(DockSpaceContext);
}

// Onglet accessible par navigation mais absent du dock (Profil, Notes).
// Ne pas utiliser `href: null` : Expo Router renvoie alors ces routes vers l'accueil.
export const HIDDEN_FROM_DOCK = { display: "none" } as const;

function isHiddenFromDock(options: {
    hidden?: boolean;
    tabBarItemStyle?: StyleProp<ViewStyle>;
}) {
    return (
        options.hidden === true ||
        StyleSheet.flatten(options.tabBarItemStyle)?.display === "none"
    );
}

// Le dock est collé au bas de l'écran : sa hauteur inclut la zone de sécurité
export function dockSpaceFor(bottomInset: number) {
    return DOCK_HEIGHT + Math.max(bottomInset, 0);
}

// Lecteur d'écran actif : le dock ne se cache jamais
function useScreenReaderEnabled() {
    const [enabled, setEnabled] = useState(false);
    useEffect(() => {
        AccessibilityInfo.isScreenReaderEnabled()
            .then(setEnabled)
            .catch(() => setEnabled(false));
        const subscription = AccessibilityInfo.addEventListener(
            "screenReaderChanged",
            setEnabled
        );
        return () => subscription.remove();
    }, []);
    return enabled;
}

// Barre d'onglets attachée au bas de l'écran (pleine largeur, liseré en haut) :
// elle glisse hors de l'écran quand le contenu défile vers le bas et
// réapparaît quand il remonte (voir hooks/useDockScroll.ts)
export function FloatingDock({
    state,
    descriptors,
    emitter,
    navigateToTab,
    insets
}: BottomTabBarProps) {
    const { colors } = useTheme();
    const visible = useDockStore((store) => store.visible);
    const show = useDockStore((store) => store.show);
    const screenReader = useScreenReaderEnabled();
    const shown = visible || screenReader;
    const height = dockSpaceFor(insets.bottom);
    const translateY = useAnimatedValue(0);

    useEffect(() => {
        Animated.timing(translateY, {
            toValue: shown ? 0 : height,
            duration: duration.normal,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true
        }).start();
    }, [shown, height, translateY]);

    // Changer d'onglet réaffiche toujours le dock
    useEffect(() => {
        show();
    }, [state.index, show]);

    const focusedKey = state.routes[state.index]?.key;

    return (
        <Animated.View
            style={[
                styles.wrapper,
                {
                    pointerEvents: shown ? "box-none" : "none",
                    transform: [{ translateY }]
                }
            ]}
        >
            <View
                accessibilityRole="tablist"
                testID="dock"
                style={[
                    styles.dock,
                    {
                        height,
                        paddingBottom: insets.bottom,
                        backgroundColor: colors.background,
                        borderTopColor: colors.border
                    }
                ]}
            >
                {state.routes
                    .filter(
                        (route) =>
                            !isHiddenFromDock(descriptors[route.key].options)
                    )
                    .map((route) => {
                        const { options } = descriptors[route.key];
                        const focused = route.key === focusedKey;
                        // Onglet actif : couleur d'accentuation (texte du thème en « Neutre »)
                        const color = focused
                            ? colors.primary
                            : colors.mutedForeground;
                        const label =
                            typeof options.tabBarLabel === "string"
                                ? options.tabBarLabel
                                : (options.title ?? route.name);

                        // Même logique que la barre par défaut de React Navigation
                        const onPress = () => {
                            const event = emitter.emit({
                                type: "tabPress",
                                target: route.key,
                                canPreventDefault: true
                            });
                            if (!focused && !event.defaultPrevented) {
                                navigateToTab(route.key);
                            }
                        };

                        return (
                            <AnimatedPressable
                                key={route.key}
                                onPress={onPress}
                                scale={0.9}
                                style={styles.item}
                                accessibilityRole="tab"
                                accessibilityState={{ selected: focused }}
                                accessibilityLabel={label}
                            >
                                {/* Icône seule (pleine si l'onglet est actif) ; le nom reste lu par l'accessibilité */}
                                {options.tabBarIcon?.({
                                    focused,
                                    color,
                                    size: 26
                                })}
                            </AnimatedPressable>
                        );
                    })}
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0
    },
    // Barre pleine largeur : fond du thème, liseré fin en haut, sans ombre
    dock: {
        flexDirection: "row",
        alignItems: "stretch",
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: 8
    },
    item: {
        flex: 1,
        height: DOCK_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        gap: 4
    }
});
