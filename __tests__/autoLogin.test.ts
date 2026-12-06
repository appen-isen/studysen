import { autoLogin } from "@/services/syncService";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
// Frontières : identifiants enregistrés et réseau WebAurion (classe Session)
let mockStored: Record<string, string | null> = {};
jest.mock("@/stores/secureStore", () => ({
    getSecureStoreItem: jest.fn(async (key: string) => mockStored[key] ?? null)
}));
const mockLogin = jest.fn();
jest.mock("@/webAurion/api/Session", () => ({
    __esModule: true,
    default: class {
        login = (...args: unknown[]) => mockLogin(...args);
        getUsername = () => "Camille MARTIN";
    }
}));
jest.mock("@/utils/widgetSync", () => ({
    clearPlanningWidgets: jest.fn(),
    clearNotesForSiri: jest.fn(),
    syncNotesToSiri: jest.fn(),
    syncPlanningWidgets: jest.fn()
}));

beforeEach(() => {
    mockStored = { username: "cmartin", password: "s3cret" };
    mockLogin.mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("autoLogin", () => {
    it("succeeds with accepted credentials", async () => {
        mockLogin.mockResolvedValue(true);
        await expect(autoLogin()).resolves.toBe("success");
    });

    // Pas de nouvelle tentative automatique dans ce cas (risque de blocage du compte)
    it("reports refused credentials separately", async () => {
        mockLogin.mockResolvedValue(false);
        await expect(autoLogin()).resolves.toBe("refused");
    });

    it("reports network or unexpected errors as a failure (retry allowed)", async () => {
        mockLogin.mockRejectedValue(new Error("Network request failed"));
        await expect(autoLogin()).resolves.toBe("failed");
    });

    it("fails without saved credentials", async () => {
        mockStored = {};
        await expect(autoLogin()).resolves.toBe("failed");
        expect(mockLogin).not.toHaveBeenCalled();
    });
});
