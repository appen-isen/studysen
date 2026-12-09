jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-modules-core", () => ({
    ...jest.requireActual("expo-modules-core"),
    requireOptionalNativeModule: jest.fn(() => ({}))
}));
jest.mock("expo-updates", () => ({
    isEnabled: true,
    updateId: "running",
    checkForUpdateAsync: jest.fn(),
    fetchUpdateAsync: jest.fn(),
    reloadAsync: jest.fn()
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Updates from "expo-updates";

const updates = Updates as jest.Mocked<typeof Updates>;

// __DEV__ vaut true sous Jest : on simule une build publiée
const g = global as unknown as { __DEV__: boolean };
let service: typeof import("@/services/appUpdates");

beforeEach(async () => {
    g.__DEV__ = false;
    jest.clearAllMocks();
    await AsyncStorage.clear();
    jest.isolateModules(() => {
        service = require("@/services/appUpdates");
    });
});
afterAll(() => {
    g.__DEV__ = true;
});

describe("checkForAppUpdate", () => {
    it("downloads a new update and returns its id", async () => {
        updates.checkForUpdateAsync.mockResolvedValue({
            isAvailable: true
        } as never);
        updates.fetchUpdateAsync.mockResolvedValue({
            isNew: true,
            manifest: { id: "v2" }
        } as never);
        await expect(service.checkForAppUpdate()).resolves.toBe("v2");
    });

    it("returns null when nothing new is published", async () => {
        updates.checkForUpdateAsync.mockResolvedValue({
            isAvailable: false
        } as never);
        await expect(service.checkForAppUpdate()).resolves.toBeNull();
        expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
    });

    it("swallows network errors", async () => {
        updates.checkForUpdateAsync.mockRejectedValue(new Error("offline"));
        await expect(service.checkForAppUpdate()).resolves.toBeNull();
    });

    it("throttles foreground checks but not forced ones", async () => {
        updates.checkForUpdateAsync.mockResolvedValue({
            isAvailable: false
        } as never);
        await service.checkForAppUpdate();
        await service.checkForAppUpdate();
        expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
        await service.checkForAppUpdate({ force: true });
        expect(updates.checkForUpdateAsync).toHaveBeenCalledTimes(2);
    });

    it("does nothing in development", async () => {
        g.__DEV__ = true;
        await expect(service.checkForAppUpdate()).resolves.toBeNull();
        expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
    });
});

describe("checkForAppUpdateInBackground", () => {
    it("downloads the update silently (applied at the next launch)", async () => {
        updates.checkForUpdateAsync.mockResolvedValue({
            isAvailable: true
        } as never);
        updates.fetchUpdateAsync.mockResolvedValue({
            isNew: true,
            manifest: { id: "v4" }
        } as never);
        await service.checkForAppUpdateInBackground();
        expect(updates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
        // Jamais de redémarrage imposé depuis la tâche de fond
        expect(updates.reloadAsync).not.toHaveBeenCalled();
    });
});
