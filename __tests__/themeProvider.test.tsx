import { Dark, Light } from "@/constants/Colors";
import { accentPalette, palettes } from "@/constants/tokens";
import useColors, { useColorScheme_ } from "@/hooks/useColors";
import {
    resolveTheme,
    ThemeProvider,
    useTheme,
    type ThemeContextValue
} from "@/providers/ThemeProvider";
import useSettingsStore, {
    initializeSettingsStore,
    THEME_VERSION
} from "@/stores/settingsStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, screen } from "@testing-library/react-native";
import * as SystemUI from "expo-system-ui";
import { colorScheme as nativeWindColorScheme } from "nativewind";
import { systemColorScheme as nativeWindSystemScheme } from "react-native-css-interop/dist/runtime/native/appearance-observables";
import { Text, View } from "react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));

// Seule l'entrée "apparence du système d'exploitation" est simulée
const mockSystem = {
    scheme: "light" as "light" | "dark",
    listeners: new Set<() => void>()
};
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => {
    const { useSyncExternalStore } = jest.requireActual("react");
    return {
        __esModule: true,
        default: () =>
            useSyncExternalStore(
                (listener: () => void) => {
                    mockSystem.listeners.add(listener);
                    return () => mockSystem.listeners.delete(listener);
                },
                () => mockSystem.scheme
            )
    };
});

async function setSystemScheme(scheme: "light" | "dark") {
    await act(() => {
        mockSystem.scheme = scheme;
        mockSystem.listeners.forEach((listener) => listener());
    });
}

const initialState = useSettingsStore.getState();
let theme: ThemeContextValue;

function Probe() {
    theme = useTheme();
    const colors = useColors();
    return (
        <View testID="screen" style={{ backgroundColor: colors.background }}>
            <Text>{`${theme.preference}/${useColorScheme_()}`}</Text>
        </View>
    );
}

// Réglages enregistrés après la migration du thème (version courante)
function saved(settings: Record<string, unknown>) {
    return JSON.stringify({ themeVersion: THEME_VERSION, ...settings });
}

async function startApp(stored?: string) {
    if (stored !== undefined) await AsyncStorage.setItem("settings", stored);
    await act(() => initializeSettingsStore());
    await render(
        <ThemeProvider>
            <Probe />
        </ThemeProvider>
    );
}

beforeEach(async () => {
    useSettingsStore.setState(initialState, true);
    await AsyncStorage.clear();
    mockSystem.scheme = "light";
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

async function storedSettings() {
    return JSON.parse((await AsyncStorage.getItem("settings")) ?? "null");
}

describe("resolveTheme", () => {
    it.each([
        ["light", "dark", "light"],
        ["dark", "light", "dark"],
        ["system", "light", "light"],
        ["system", "dark", "dark"],
        ["system", null, "light"]
    ] as const)("%s with OS %s resolves to %s", (pref, os, expected) => {
        expect(resolveTheme(pref, os)).toBe(expected);
    });
});

describe("ThemeProvider", () => {
    it("1. starts in the light theme on a new installation, even on a dark phone", async () => {
        mockSystem.scheme = "dark";
        await startApp();
        expect(theme.preference).toBe("light");
        expect(theme.resolvedTheme).toBe("light");
        expect(theme.isDark).toBe(false);
        expect(theme.colors.background).toBe("#FFFFFF");
    });

    it("2. switches from light to dark immediately and persists it", async () => {
        await startApp();
        await act(() => theme.setTheme("dark"));
        expect(theme.resolvedTheme).toBe("dark");
        expect(theme.colors.background).toBe("#16181C");
        expect(screen.getByText("dark/dark")).toBeTruthy();
        expect((await storedSettings()).theme).toBe("dark");
    });

    it("3. switches from dark to light", async () => {
        await startApp(saved({ theme: "dark" }));
        expect(theme.resolvedTheme).toBe("dark");
        await act(() => theme.setTheme("light"));
        expect(theme.resolvedTheme).toBe("light");
        expect((await storedSettings()).theme).toBe("light");
    });

    it("4. resolves system mode to light when the OS is light", async () => {
        await startApp(saved({ theme: "system" }));
        expect(theme.preference).toBe("system");
        expect(theme.resolvedTheme).toBe("light");
    });

    it("5. resolves system mode to dark when the OS is dark", async () => {
        mockSystem.scheme = "dark";
        await startApp(saved({ theme: "system" }));
        expect(theme.resolvedTheme).toBe("dark");
    });

    it("6. follows OS appearance changes in system mode", async () => {
        await startApp(saved({ theme: "system" }));
        await setSystemScheme("dark");
        expect(theme.resolvedTheme).toBe("dark");
        await setSystemScheme("light");
        expect(theme.resolvedTheme).toBe("light");
    });

    it("7. ignores OS appearance changes with an explicit preference", async () => {
        await startApp(saved({ theme: "dark" }));
        await setSystemScheme("light");
        expect(theme.resolvedTheme).toBe("dark");
        await act(() => theme.setTheme("light"));
        await setSystemScheme("dark");
        expect(theme.resolvedTheme).toBe("light");
    });

    it("8. restores a persisted preference and keeps other settings", async () => {
        await startApp(saved({ theme: "dark", campus: "Brest" }));
        expect(theme.preference).toBe("dark");
        expect(useSettingsStore.getState().settings.campus).toBe("Brest");
        await act(() => theme.setTheme("system"));
        expect((await storedSettings()).campus).toBe("Brest");
    });

    it.each([
        ["an unknown theme", saved({ theme: "blue", campus: "Caen" })],
        ["a null theme", saved({ theme: null })],
        ["corrupted JSON", "{not json"],
        ["a non-object value", "42"],
        ["an array", "[1,2]"]
    ])("9. falls back to the light default for %s", async (_label, stored) => {
        mockSystem.scheme = "dark";
        await startApp(stored);
        expect(theme.preference).toBe("light");
        expect(theme.resolvedTheme).toBe("light");
    });

    it("9. keeps valid settings next to an invalid theme", async () => {
        await startApp(saved({ theme: "blue", campus: "Caen" }));
        expect(useSettingsStore.getState().settings.campus).toBe("Caen");
    });

    it("10. starts with the light default when reading storage fails", async () => {
        jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(
            new Error("disk")
        );
        await startApp();
        expect(theme.isReady).toBe(true);
        expect(theme.preference).toBe("light");
    });

    it("10. still applies the theme when writing storage fails", async () => {
        jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(
            new Error("disk full")
        );
        await startApp();
        await act(async () => theme.setTheme("dark"));
        expect(theme.resolvedTheme).toBe("dark");
    });

    it("10. ignores invalid values passed to setTheme", async () => {
        await startApp();
        await act(() => theme.setTheme("blue" as never));
        expect(theme.preference).toBe("light");
    });

    it("keeps the theme of settings saved by older versions, and stamps the version", async () => {
        // Ancienne installation : "light" était sauvegardé par défaut à la connexion
        mockSystem.scheme = "dark";
        await startApp(JSON.stringify({ theme: "light", campus: "Brest" }));
        expect(theme.preference).toBe("light");
        expect(theme.resolvedTheme).toBe("light");
        expect(useSettingsStore.getState().settings.campus).toBe("Brest");
        expect(await storedSettings()).toMatchObject({
            theme: "light",
            themeVersion: THEME_VERSION,
            campus: "Brest"
        });
    });

    it("keeps a dark theme chosen with an older version", async () => {
        await startApp(JSON.stringify({ theme: "dark" }));
        expect(theme.preference).toBe("dark");
    });

    it("keeps an explicit choice made after the migration", async () => {
        await startApp(JSON.stringify({ theme: "light" }));
        await act(() => theme.setTheme("dark"));
        // Redémarrage de l'application
        useSettingsStore.setState(initialState, true);
        await act(() => initializeSettingsStore());
        expect(useSettingsStore.getState().settings.theme).toBe("dark");
    });

    it("does not migrate settings already at the current version", async () => {
        await startApp(saved({ theme: "light" }));
        expect(theme.preference).toBe("light");
    });

    it("6. pushes OS changes to NativeWind in the same render (no text delay)", async () => {
        await startApp(saved({ theme: "system" }));
        expect(nativeWindSystemScheme.get()).toBe("light");
        await setSystemScheme("dark");
        // Le fond (React) et le texte (classes NativeWind) changent ensemble
        expect(theme.resolvedTheme).toBe("dark");
        expect(nativeWindSystemScheme.get()).toBe("dark");
        await setSystemScheme("light");
        expect(nativeWindSystemScheme.get()).toBe("light");
    });

    it("7. does not push the OS scheme to NativeWind with an explicit preference", async () => {
        await act(() => nativeWindSystemScheme.set("light"));
        await startApp(saved({ theme: "dark" }));
        await setSystemScheme("dark");
        expect(nativeWindSystemScheme.get()).toBe("light");
    });

    it("11. exposes the semantic palette and syncs every integration", async () => {
        await startApp();
        expect(theme.colors).toBe(palettes.light);
        expect(theme.tokens.palettes).toBe(palettes);

        const nativeWindSet = jest.spyOn(nativeWindColorScheme, "set");
        await act(() => theme.setTheme("dark"));
        expect(theme.colors).toBe(palettes.dark);
        expect(nativeWindSet).toHaveBeenLastCalledWith("dark");
        expect(SystemUI.setBackgroundColorAsync).toHaveBeenLastCalledWith(
            palettes.dark.background
        );

        await act(() => theme.setTheme("system"));
        expect(nativeWindSet).toHaveBeenLastCalledWith("system");
    });

    it("12. re-renders theme consumers after a preference change", async () => {
        await startApp();
        expect(screen.getByTestId("screen")).toHaveStyle({
            backgroundColor: "#FFFFFF"
        });
        await act(() => theme.setTheme("dark"));
        expect(screen.getByTestId("screen")).toHaveStyle({
            backgroundColor: "#16181C"
        });
    });

    it("13. keeps the legacy useColors palettes", async () => {
        let colors: typeof Light | undefined;
        function Legacy() {
            colors = useColors();
            return null;
        }
        await act(() => initializeSettingsStore());
        await render(
            <ThemeProvider>
                <Legacy />
                <Probe />
            </ThemeProvider>
        );
        // Mêmes valeurs (copie : la couleur d'accentuation y est appliquée)
        expect(colors).toEqual(Light);
        await act(() => theme.setTheme("dark"));
        expect(colors).toEqual(Dark);
        expect(colors?.black).toBe(palettes.dark.foreground);
    });

    it("14. renders theme-dependent content only after initialization", async () => {
        await render(
            <ThemeProvider>
                <Probe />
            </ThemeProvider>
        );
        expect(screen.queryByTestId("screen")).toBeNull();
        expect(SystemUI.setBackgroundColorAsync).not.toHaveBeenCalled();

        await act(() => initializeSettingsStore());
        expect(screen.getByTestId("screen")).toBeTruthy();
        expect(theme.isReady).toBe(true);
    });

    it("throws a clear error outside the provider", async () => {
        await expect(render(<Probe />)).rejects.toThrow(
            "useTheme must be used inside <ThemeProvider>"
        );
    });
});

describe("accent color", () => {
    it("is neutral by default", async () => {
        await startApp();
        expect(theme.accentColor).toBe("neutral");
        expect(theme.colors).toEqual(palettes.light);
    });

    it("applies the chosen accent to the theme and the legacy palette", async () => {
        await startApp(saved({ theme: "dark", accentColor: "red" }));
        expect(theme.colors.primary).toBe(accentPalette("dark", "red").primary);
        expect(theme.colors.background).toBe(palettes.dark.background);
    });

    it("follows a change made in the settings", async () => {
        await startApp(saved({ theme: "light" }));
        await act(() =>
            useSettingsStore.getState().setSettings("accentColor", "blue")
        );
        expect(theme.colors.primary).toBe(
            accentPalette("light", "blue").primary
        );
    });

    it("falls back to neutral for an unknown stored value", async () => {
        await startApp(saved({ accentColor: "rainbow" }));
        expect(useSettingsStore.getState().settings.accentColor).toBe(
            "neutral"
        );
    });
});
