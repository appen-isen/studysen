import {
    getStartupRoute,
    prepareStartup,
    startDeferredSync
} from "@/services/startup";

// Frontières simulées : stockage sécurisé et démarrage de la synchronisation
const mockSecureStore: Record<string, string | null> = {};
jest.mock("@/stores/secureStore", () => ({
    getSecureStoreItem: jest.fn(
        async (key: string) => mockSecureStore[key] ?? null
    )
}));
const mockStartAutoSync = jest.fn();
jest.mock("@/services/syncService", () => ({
    startAutoSync: () => mockStartAutoSync()
}));
const mockEnableBackgroundSync = jest.fn(async () => undefined);
jest.mock("@/services/backgroundSync", () => ({
    enableBackgroundSync: () => mockEnableBackgroundSync()
}));

beforeEach(() => {
    delete mockSecureStore.username;
    delete mockSecureStore.password;
    mockStartAutoSync.mockClear();
    mockEnableBackgroundSync.mockClear();
});

describe("startup route", () => {
    it("opens the home screen directly when credentials are saved", async () => {
        mockSecureStore.username = "cmartin";
        mockSecureStore.password = "s3cret";
        await expect(prepareStartup()).resolves.toBe("/(tabs)");
        expect(getStartupRoute()).toBe("/(tabs)");
        // La synchro attend la fin de l'écran de lancement
        expect(mockStartAutoSync).not.toHaveBeenCalled();
        startDeferredSync();
        startDeferredSync();
        expect(mockStartAutoSync).toHaveBeenCalledTimes(1);
        // Planning et notes relus aussi quand l'app est fermée
        expect(mockEnableBackgroundSync).toHaveBeenCalledTimes(1);
    });

    it("opens the login screen without saved credentials", async () => {
        await expect(prepareStartup()).resolves.toBe("/login");
        expect(getStartupRoute()).toBe("/login");
        startDeferredSync();
        expect(mockStartAutoSync).not.toHaveBeenCalled();
        expect(mockEnableBackgroundSync).not.toHaveBeenCalled();
    });

    it("opens the login screen when only part of the credentials remains", async () => {
        mockSecureStore.username = "cmartin";
        await expect(prepareStartup()).resolves.toBe("/login");
        expect(mockStartAutoSync).not.toHaveBeenCalled();
    });
});
