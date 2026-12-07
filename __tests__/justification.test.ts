import useAbsencesStore from "@/stores/absencesStore";
import useSessionStore from "@/stores/sessionStore";
import type Session from "@/webAurion/api/Session";
import {
    retryJustification,
    sendJustification,
    useJustificationStore
} from "@/services/justification";
import { AurionHttpError } from "@/webAurion/api/errors";

jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn(async () => null),
    saveStateToStorage: jest.fn(),
    clearStateFromStorage: jest.fn()
}));
jest.mock("@/stores/sessionStore", () => {
    const { create } = jest.requireActual("zustand");
    return { __esModule: true, default: create(() => ({ session: null })) };
});
jest.mock("@/services/syncService", () => ({
    updateAbsences: jest.fn(async () => true),
    refreshAbsenceReminders: jest.fn(async () => undefined)
}));

const submitUnavailability = jest.fn();
const values = {
    start: new Date(2026, 11, 3, 17, 30),
    end: new Date(2026, 11, 3, 19, 30),
    reason: "12030120",
    comment: "Présent via Zoom"
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    jest.clearAllMocks();
    useJustificationStore.setState({ pending: null });
    useAbsencesStore.getState().clearAbsences();
    useSessionStore.setState({
        session: { submitUnavailability } as unknown as Session
    });
});

describe("justification en arrière-plan", () => {
    it("envoie, efface le brouillon et marque l'absence justifiée", async () => {
        submitUnavailability.mockResolvedValueOnce(undefined);
        useAbsencesStore.getState().saveDraft("abs-1", {
            start: "",
            end: "",
            reason: "",
            comment: "Présent via Zoom",
            updatedAt: 1
        });
        expect(
            sendJustification({ draftKey: "abs-1", absenceId: "abs-1", values })
        ).toBe(true);
        expect(useJustificationStore.getState().pending?.status).toBe(
            "sending"
        );
        await flush();
        expect(useJustificationStore.getState().pending?.status).toBe("sent");
        expect(useAbsencesStore.getState().drafts).toEqual({});
        expect(useAbsencesStore.getState().submittedIds).toEqual(["abs-1"]);
    });

    it("garde le brouillon en cas d'échec, puis réessaie la même saisie", async () => {
        submitUnavailability
            .mockRejectedValueOnce(
                new AurionHttpError(500, "/faces/X.xhtml", "<html>")
            )
            .mockResolvedValueOnce(undefined);
        const proof = {
            name: "certificat.pdf",
            type: "application/pdf",
            bytes: new Uint8Array([1])
        };
        sendJustification({ draftKey: "new", absenceId: null, values, proof });
        await flush();
        const failed = useJustificationStore.getState().pending!;
        expect(failed.status).toBe("failed");
        expect(failed.error).toMatch(/WebAurion a rencontré une erreur/);
        expect(failed.error).not.toMatch(/<html>|500/);

        retryJustification();
        await flush();
        expect(useJustificationStore.getState().pending?.status).toBe("sent");
        expect(submitUnavailability).toHaveBeenLastCalledWith(values, proof);
    });

    it("refuse un second envoi pendant le premier", () => {
        submitUnavailability.mockReturnValue(new Promise(() => undefined));
        expect(
            sendJustification({ draftKey: "a", absenceId: null, values })
        ).toBe(true);
        expect(
            sendJustification({ draftKey: "b", absenceId: null, values })
        ).toBe(false);
    });
});
