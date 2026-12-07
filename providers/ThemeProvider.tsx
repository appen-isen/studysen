import {
    accentPalette,
    tokens,
    type AccentColor,
    type SemanticColors
} from "@/constants/tokens";
import { NAV_THEME } from "@/lib/theme";
import useSettingsStore, {
    isThemePreference,
    type ThemePreference
} from "@/stores/settingsStore";
import { ThemeProvider as NavigationThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { colorScheme as nativeWindColorScheme, vars } from "nativewind";
import {
    createContext,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    type ReactNode
} from "react";
import { Platform, StyleSheet, useColorScheme, View } from "react-native";

// État "thème système" interne de NativeWind (react-native-css-interop 0.2.7).
// NativeWind ignore les changements d'apparence tant que l'app n'est pas "active"
// (ex. bascule depuis le Centre de contrôle) : le texte stylé par classes changeait
// alors après le fond. On lui transmet nous-mêmes le thème résolu par React.
// À revoir si NativeWind est mis à jour (chemin interne).
const nativeWindSystemScheme: { set(value: ResolvedTheme): void } | null =
    Platform.OS === "web"
        ? null
        : require("react-native-css-interop/dist/runtime/native/appearance-observables")
              .systemColorScheme;

export type ResolvedTheme = "light" | "dark";
export type { ThemePreference };

export type ThemeContextValue = {
    preference: ThemePreference; // Choix de l'utilisateur
    resolvedTheme: ResolvedTheme; // Thème réellement affiché
    isDark: boolean;
    isReady: boolean; // Préférence restaurée depuis le stockage
    tokens: typeof tokens;
    colors: SemanticColors; // Palette sémantique du thème affiché (accent compris)
    accentColor: AccentColor; // Couleur d'accentuation choisie
    setTheme: (preference: ThemePreference) => void;
};

// "system" suit le système d'exploitation ; toute valeur inconnue retombe sur le thème clair
export function resolveTheme(
    preference: ThemePreference,
    systemScheme: string | null | undefined
): ResolvedTheme {
    if (preference === "system") {
        return systemScheme === "dark" ? "dark" : "light";
    }
    return preference === "dark" ? "dark" : "light";
}

// "#RRGGBB" → "r g b" (format des variables CSS de global.css)
export function hexToChannels(hex: string): string {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
}

function setTheme(preference: ThemePreference) {
    if (!isThemePreference(preference)) return;
    useSettingsStore.getState().setSettings("theme", preference);
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Fournisseur unique du thème : la préférence vit dans le store des réglages,
// ce composant la résout et synchronise NativeWind, la navigation,
// la barre d'état et le fond natif de l'application.
export function ThemeProvider({ children }: { children: ReactNode }) {
    const preference = useSettingsStore((state) => state.settings.theme);
    const isReady = useSettingsStore((state) => state.isLoaded);
    const systemScheme = useColorScheme();
    const accentColor = useSettingsStore((state) => state.settings.accentColor);
    const resolvedTheme = resolveTheme(preference, systemScheme);
    const colors = useMemo(
        () => accentPalette(resolvedTheme, accentColor),
        [resolvedTheme, accentColor]
    );

    // Classes NativeWind (bg-primary, text-primary...) : mêmes couleurs d'accentuation
    const accentVars = useMemo(
        () =>
            vars({
                "--primary": hexToChannels(colors.primary),
                "--primary-foreground": hexToChannels(colors.primaryForeground),
                "--ring": hexToChannels(colors.ring)
            }),
        [colors]
    );

    // Navigation (React Navigation) : couleur principale suivant l'accent
    const navigationTheme = useMemo(() => {
        const base = NAV_THEME[resolvedTheme];
        return {
            ...base,
            colors: { ...base.colors, primary: colors.primary }
        };
    }, [resolvedTheme, colors.primary]);

    // NativeWind (et React Native Reusables) : sur mobile, NativeWind applique
    // la préférence via Appearance ("system" laisse le système décider)
    const nativeWindTheme = Platform.OS === "web" ? resolvedTheme : preference;
    useLayoutEffect(() => {
        if (!isReady) return;
        if (Platform.OS === "web") {
            document.documentElement.classList.toggle(
                "dark",
                nativeWindTheme === "dark"
            );
        }
        nativeWindColorScheme.set(nativeWindTheme);
    }, [isReady, nativeWindTheme]);

    // Mode "system" : NativeWind change de thème dans le même rendu que React,
    // même quand l'app n'est pas au premier plan (texte et fond restent synchronisés)
    useLayoutEffect(() => {
        if (!isReady || preference !== "system") return;
        nativeWindSystemScheme?.set(resolvedTheme);
    }, [isReady, preference, resolvedTheme]);

    // Fond de la vue racine native (visible derrière les transitions et le clavier)
    useEffect(() => {
        if (!isReady) return;
        SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
    }, [isReady, colors.background]);

    const value = useMemo<ThemeContextValue>(
        () => ({
            preference,
            resolvedTheme,
            isDark: resolvedTheme === "dark",
            isReady,
            tokens,
            colors,
            accentColor,
            setTheme
        }),
        [preference, resolvedTheme, isReady, colors, accentColor]
    );

    // Rien n'est rendu avant la restauration de la préférence (le splash screen reste affiché)
    if (!isReady) return null;

    return (
        <ThemeContext.Provider value={value}>
            <NavigationThemeProvider value={navigationTheme}>
                {/* Texte sombre en thème clair, texte clair en thème sombre */}
                <StatusBar style={resolvedTheme === "dark" ? "light" : "dark"} />
                {/* Toujours rendue (jamais conditionnelle) : changer d'accent ne remonte pas l'app */}
                <View style={[styles.root, accentVars]}>{children}</View>
            </NavigationThemeProvider>
        </ThemeContext.Provider>
    );
}

export function useTheme(): ThemeContextValue {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error("useTheme must be used inside <ThemeProvider>");
    }
    return context;
}

const styles = StyleSheet.create({
    root: { flex: 1 }
});
