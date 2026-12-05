import Preferences from "@/app/(settings)/preferences";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { act, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("react-native-reanimated", () => ({
    __esModule: true,
    default: {
        createAnimatedComponent: (component: unknown) => component,
        View: require("react-native").View
    },
    useAnimatedStyle: () => ({}),
    withTiming: (value: unknown) => value,
    useSharedValue: (value: unknown) => ({ value }),
    useDerivedValue: (value: unknown) => ({ value }),
    // Animations d'apparition de la liste déroulante (React Native Reusables)
    FadeIn: { reduceMotion: () => undefined },
    FadeOut: { reduceMotion: () => undefined },
    ReduceMotion: { System: "system" }
}));
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));
jest.mock("expo-router", () => ({
    useRouter: () => ({ back: jest.fn(), push: jest.fn() })
}));
jest.mock("@/services/syncService", () => ({
    refreshAbsenceReminders: jest.fn(),
    refreshCourseNotifications: jest.fn()
}));
jest.mock("@/utils/notificationConfig", () => ({
    getNotificationPermission: jest.fn(async () => "granted"),
    registerDeviceForNotifications: jest.fn(),
    requestPermissions: jest.fn(),
    sendTestNotification: jest.fn(),
    syncSeasonalGreetings: jest.fn(),
    unregisterDeviceForNotifications: jest.fn()
}));

const SAFE_AREA = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 }
};
const initialState = useSettingsStore.getState();

// Seule la date est simulée (les minuteurs restent réels pour le rendu)
function today(date: Date) {
    jest.useFakeTimers({
        now: date,
        doNotFake: [
            "setImmediate",
            "clearImmediate",
            "setTimeout",
            "clearTimeout",
            "setInterval",
            "clearInterval",
            "nextTick",
            "queueMicrotask",
            "requestAnimationFrame",
            "cancelAnimationFrame"
        ]
    });
}

async function renderSettings() {
    await render(
        <SafeAreaProvider initialMetrics={SAFE_AREA}>
            <ThemeProvider>
                <Preferences />
            </ThemeProvider>
        </SafeAreaProvider>
    );
}

describe("seasonal settings", () => {
    beforeEach(() =>
        useSettingsStore.setState({ ...initialState, isLoaded: true }, true)
    );
    afterEach(() => jest.useRealTimers());

    it("are shown during the festive season", async () => {
        today(new Date(2026, 11, 20));
        await renderSettings();
        expect(await screen.findByText("Décorations de saison")).toBeTruthy();
        expect(screen.getByText("Vœux de fin d'année")).toBeTruthy();
    });

    it("disappear once January 6th is over", async () => {
        today(new Date(2027, 0, 7, 8, 0));
        await renderSettings();
        expect(await screen.findByText("Rappels de cours")).toBeTruthy();
        expect(screen.queryByText("Décorations de saison")).toBeNull();
        expect(screen.queryByText("Vœux de fin d'année")).toBeNull();
    });

    it("come back on December 1st", async () => {
        today(new Date(2027, 11, 1, 8, 0));
        await renderSettings();
        expect(await screen.findByText("Décorations de saison")).toBeTruthy();
    });
});

describe("default avatar setting", () => {
    beforeEach(() =>
        useSettingsStore.setState({ ...initialState, isLoaded: true }, true)
    );

    it("is greyed out under « Masquer ma photo » until the photo is hidden", async () => {
        await renderSettings();
        const trigger = await screen.findByLabelText("Avatar par défaut");
        expect(trigger).toBeDisabled();

        await act(() =>
            useSettingsStore.getState().setSettings("hideProfilePhoto", true)
        );
        expect(screen.getByLabelText("Avatar par défaut")).toBeEnabled();
    });
});
