import { FONT_LOAD_TIMEOUT_MS, useAppFonts } from "@/hooks/useAppFonts";
import { act, renderHook } from "@testing-library/react-native";

// Seule frontière simulée : le module natif d'expo-font (ExpoFontLoader)
const mockLoadFontFamilyAsync = jest.fn((..._args: unknown[]) => new Promise(() => {}));
jest.mock("../node_modules/expo-font/build/ExpoFontLoader", () => ({
    __esModule: true,
    default: {
        getLoadedFonts: () => [],
        loadAsync: jest.fn(() => Promise.resolve()),
        loadFontFamilyAsync: (...args: unknown[]) => mockLoadFontFamilyAsync(...args)
    }
}));

// Chargement bloqué : l'application n'attend pas indéfiniment
it("stops waiting for fonts after the timeout", async () => {
    jest.useFakeTimers();

    const { result, unmount } = await renderHook(() => useAppFonts());
    expect(result.current).toBe(false);

    await act(() => jest.advanceTimersByTime(FONT_LOAD_TIMEOUT_MS - 1));
    expect(result.current).toBe(false);

    await act(() => jest.advanceTimersByTime(1));
    expect(result.current).toBe(true);
    await unmount();
    jest.useRealTimers();
});
