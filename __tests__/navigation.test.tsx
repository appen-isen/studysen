import { FloatingDock, HIDDEN_FROM_DOCK } from "@/components/FloatingDock";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { act } from "@testing-library/react-native";
import { router, Tabs } from "expo-router";
import { renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));

const initialSettings = useSettingsStore.getState();
beforeEach(() =>
    useSettingsStore.setState({ ...initialSettings, isLoaded: true }, true)
);

// Mini-app reprenant la configuration des onglets de app/(tabs)/_layout.tsx
async function renderTabs() {
    await renderRouter(
        {
            "(tabs)/_layout": () => (
                <ThemeProvider>
                    <Tabs
                        tabBar={(props) => <FloatingDock {...props} />}
                        screenOptions={{ headerShown: false }}
                    >
                        <Tabs.Screen name="index" options={{ title: "Accueil" }} />
                        <Tabs.Screen
                            name="settings"
                            options={{ title: "Profil", tabBarItemStyle: HIDDEN_FROM_DOCK }}
                        />
                        <Tabs.Screen
                            name="notes"
                            options={{ title: "Notes", tabBarItemStyle: HIDDEN_FROM_DOCK }}
                        />
                    </Tabs>
                </ThemeProvider>
            ),
            "(tabs)/index": () => <Text>HOME</Text>,
            "(tabs)/settings": () => <Text>PROFILE</Text>,
            "(tabs)/notes": () => <Text>NOTES</Text>
        },
        { initialUrl: "/" }
    );
}

describe("tabs hidden from the dock", () => {
    it("are not shown in the dock", async () => {
        await renderTabs();
        expect(screen.getByLabelText("Accueil")).toBeTruthy();
        expect(screen.queryByLabelText("Profil")).toBeNull();
        expect(screen.queryByLabelText("Notes")).toBeNull();
    });

    // Régression : avec `href: null`, Expo Router renvoyait ces routes vers l'accueil
    it("stay reachable from the side panel (Profil, Mes notes)", async () => {
        await renderTabs();
        await act(() => router.navigate("/settings"));
        expect(screen).toHavePathname("/settings");
        expect(screen.getByText("PROFILE")).toBeTruthy();

        await act(() => router.navigate("/notes"));
        expect(screen).toHavePathname("/notes");
        expect(screen.getByText("NOTES")).toBeTruthy();
    });
});
