import { UserAvatar } from "@/components/ProfileMenu";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { act, render, screen } from "@testing-library/react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));
jest.mock("expo-router", () => ({ useRouter: () => ({}) }));
jest.mock("@/hooks/useStudentInfo", () => ({
    useLoginId: () => null,
    useStudentInfo: () => ({ campus: "Nantes" })
}));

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

async function renderAvatar(hat = true) {
    await render(
        <ThemeProvider>
            <UserAvatar hat={hat} />
        </ThemeProvider>
    );
}

describe("Christmas hat on the avatar", () => {
    beforeEach(() =>
        useSettingsStore.setState({ ...initialState, isLoaded: true }, true)
    );
    afterEach(() => jest.useRealTimers());

    it("appears during the festive season", async () => {
        today(new Date(2026, 11, 20));
        await renderAvatar();
        expect(
            screen.getByTestId("santa-hat", { includeHiddenElements: true })
        ).toBeTruthy();
    });

    it("is gone the rest of the year", async () => {
        today(new Date(2026, 5, 20));
        await renderAvatar();
        expect(
            screen.queryByTestId("santa-hat", { includeHiddenElements: true })
        ).toBeNull();
    });

    it("can be turned off in the settings", async () => {
        today(new Date(2026, 11, 20));
        await act(() =>
            useSettingsStore
                .getState()
                .setSettings("seasonalDecorations", false)
        );
        await renderAvatar();
        expect(
            screen.queryByTestId("santa-hat", { includeHiddenElements: true })
        ).toBeNull();
    });

    it("is left off the home avatar, whose logo already wears one", async () => {
        today(new Date(2026, 11, 20));
        await renderAvatar(false);
        expect(
            screen.queryByTestId("santa-hat", { includeHiddenElements: true })
        ).toBeNull();
    });
});
