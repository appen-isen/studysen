import { autoLogin, enableAutoRelogin } from "@/services/syncService";
import Session from "@/webAurion/api/Session";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
// Frontières : identifiants enregistrés et réseau WebAurion (classe Session)
let mockStored: Record<string, string | null> = {};
jest.mock("@/stores/secureStore", () => ({
    getSecureStoreItem: jest.fn(async (key: string) => mockStored[key] ?? null)
}));
const mockLogin = jest.fn();
const mockResumeSso = jest.fn();
jest.mock("@/webAurion/api/Session", () => ({
    __esModule: true,
    default: class {
        login = (...args: unknown[]) => mockLogin(...args);
        resumeSso = () => mockResumeSso();
        setReauthenticator = jest.fn();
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
    // Par défaut, pas de session SSO valide : le mot de passe est nécessaire
    mockResumeSso.mockReset().mockResolvedValue(false);
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("autoLogin", () => {
    it("reopens the session through ISEN single sign-on without the password", async () => {
        mockResumeSso.mockResolvedValue(true);
        await expect(autoLogin()).resolves.toBe("success");
        expect(mockLogin).not.toHaveBeenCalled();
    });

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

describe("automatic re-login when the WebAurion session expires", () => {
    function reauthenticator() {
        const session = new Session();
        enableAutoRelogin(session);
        const mock = session.setReauthenticator as unknown as jest.Mock;
        return mock.mock.calls[0][0] as () => Promise<boolean>;
    }

    it("uses ISEN single sign-on first, without the password", async () => {
        mockResumeSso.mockResolvedValue(true);
        await expect(reauthenticator()()).resolves.toBe(true);
        expect(mockLogin).not.toHaveBeenCalled();
    });

    it("falls back to the saved password once single sign-on has expired", async () => {
        mockLogin.mockResolvedValue(true);
        await expect(reauthenticator()()).resolves.toBe(true);
        expect(mockLogin).toHaveBeenCalledWith("cmartin", "s3cret");
    });

    it("stops after refused credentials (no account lockout)", async () => {
        mockLogin.mockResolvedValue(false);
        const relogin = reauthenticator();
        await expect(relogin()).resolves.toBe(false);
        await expect(relogin()).resolves.toBe(false);
        expect(mockLogin).toHaveBeenCalledTimes(1);
    });
});
