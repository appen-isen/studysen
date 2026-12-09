jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
// Module natif expo-in-app-updates simulé
const mockInApp = {
    checkForUpdate: jest.fn(),
    startUpdate: jest.fn(async () => true)
};
jest.mock("expo-modules-core", () => ({
    ...jest.requireActual("expo-modules-core"),
    requireOptionalNativeModule: jest.fn((name: string) =>
        name === "ExpoInAppUpdates" ? mockInApp : null
    )
}));
jest.mock("@/utils/notificationConfig", () => ({
    notifyStoreUpdate: jest.fn(() => Promise.resolve())
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { notifyStoreUpdate } from "@/utils/notificationConfig";

const notify = notifyStoreUpdate as jest.Mock;
// __DEV__ vaut true sous Jest : on simule une build publiée
const g = global as unknown as { __DEV__: boolean };
let service: typeof import("@/services/storeUpdates");

beforeEach(async () => {
    g.__DEV__ = false;
    jest.clearAllMocks();
    await AsyncStorage.clear();
    jest.isolateModules(() => {
        service = require("@/services/storeUpdates");
    });
});
afterAll(() => {
    g.__DEV__ = true;
});

describe("store updates", () => {
    it("shows the update button and notifies once per store version", async () => {
        mockInApp.checkForUpdate.mockResolvedValue({
            updateAvailable: true,
            storeVersion: "1.8.0"
        });
        await expect(service.checkStoreUpdate({ force: true })).resolves.toBe(
            true
        );
        expect(service.useStoreUpdateStore.getState()).toMatchObject({
            available: true,
            storeVersion: "1.8.0"
        });
        await service.checkStoreUpdate({ force: true });
        expect(notify).toHaveBeenCalledTimes(1);
    });

    it("hides the button once the installed app is up to date", async () => {
        mockInApp.checkForUpdate.mockResolvedValue({ updateAvailable: false });
        await expect(service.checkStoreUpdate({ force: true })).resolves.toBe(
            false
        );
        expect(service.useStoreUpdateStore.getState().available).toBe(false);
        expect(notify).not.toHaveBeenCalled();
    });

    it("ignores store errors (offline)", async () => {
        mockInApp.checkForUpdate.mockRejectedValue(new Error("offline"));
        await expect(service.checkStoreUpdate({ force: true })).resolves.toBe(
            false
        );
    });

    it("throttles foreground checks", async () => {
        mockInApp.checkForUpdate.mockResolvedValue({ updateAvailable: false });
        await service.checkStoreUpdate();
        await service.checkStoreUpdate();
        expect(mockInApp.checkForUpdate).toHaveBeenCalledTimes(1);
    });

    it("starts the Google Play immediate update on Android", async () => {
        Platform.OS = "android";
        await service.startStoreUpdate();
        expect(mockInApp.startUpdate).toHaveBeenCalledWith(1);
        Platform.OS = "ios";
        await service.startStoreUpdate();
        expect(mockInApp.startUpdate).toHaveBeenLastCalledWith();
    });
});
