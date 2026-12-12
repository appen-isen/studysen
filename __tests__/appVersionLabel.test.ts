// Module natif expo-updates simulé (défini dans la fabrique : les imports
// sont remontés avant le reste du fichier)
jest.mock("expo-modules-core", () => ({
    ...jest.requireActual("expo-modules-core"),
    requireOptionalNativeModule: () => ({})
}));
jest.mock("expo-updates", () => ({
    isEnabled: true,
    isEmbeddedLaunch: false,
    updateId: "3f8a2c1d-9b7e-4c55-a1f0-0123456789ab"
}));

import { appVersionLabel, currentUpdateShortId } from "@/services/appUpdates";

const mockUpdates = require("expo-updates") as {
    isEmbeddedLaunch: boolean;
    updateId: string | null;
};

beforeEach(() => {
    mockUpdates.isEmbeddedLaunch = false;
    mockUpdates.updateId = "3f8a2c1d-9b7e-4c55-a1f0-0123456789ab";
});

it("affiche la mise à jour installée à côté de la version", () => {
    expect(currentUpdateShortId()).toBe("3f8a2c1d");
    expect(appVersionLabel("1.9.0")).toBe("1.9.0 (3f8a2c1d)");
});

it("code d'origine du binaire : la version seule", () => {
    mockUpdates.isEmbeddedLaunch = true;
    expect(appVersionLabel("1.9.0")).toBe("1.9.0");
});

it("sans version : rien", () => {
    expect(appVersionLabel(null)).toBeNull();
});
