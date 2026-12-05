import { useAppFonts } from "@/hooks/useAppFonts";
import { renderHook, waitFor } from "@testing-library/react-native";

// Seule frontière simulée : le module natif d'expo-font (ExpoFontLoader)
const mockLoadFontFamilyAsync = jest.fn((..._args: unknown[]) => Promise.reject(new Error("corrupted font")));
jest.mock("../node_modules/expo-font/build/ExpoFontLoader", () => ({
    __esModule: true,
    default: {
        getLoadedFonts: () => [],
        loadAsync: jest.fn(() => Promise.resolve()),
        loadFontFamilyAsync: (...args: unknown[]) => mockLoadFontFamilyAsync(...args)
    }
}));

// Échec du chargement : l'application démarre quand même (police système)
it("reports ready with a system font fallback when loading fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await renderHook(() => useAppFonts());

    await waitFor(() => expect(result.current).toBe(true));
    expect(warn).toHaveBeenCalledWith("Font loading failed, using system font", expect.any(Error));
});
