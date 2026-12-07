import useCacheStore, { peekCache } from "@/stores/cacheStore";
import useSessionStore from "@/stores/sessionStore";
import type Session from "@/webAurion/api/Session";
import {
    getInternationalPeriods,
    getUnavailabilityFormInfo,
    prefetch
} from "@/services/webaurionCache";

jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn(async () => null),
    saveStateToStorage: jest.fn(),
    clearStateFromStorage: jest.fn()
}));
jest.mock("@/stores/sessionStore", () => {
    const { create } = jest.requireActual("zustand");
    return { __esModule: true, default: create(() => ({ session: null })) };
});

const FORM = {
    reasonOptions: [{ value: "12030120", label: "En cours de validation" }],
    defaultReason: "12030120",
    required: {
        start: true,
        end: true,
        reason: true,
        comment: true,
        proof: false
    },
    description: "",
    proofDescription: "",
    evaluationLabel: null
};
const PERIOD = {
    id: "1",
    frame: "Stage M1",
    country: "Irlande",
    weeks: "12",
    period: "02/06/2026 - 29/08/2026",
    accepted: "yes" as const,
    validated: "unknown" as const,
    documents: ""
};

const session = {
    fetchUnavailabilityFormInfo: jest.fn(async () => FORM),
    fetchInternationalPeriods: jest.fn(async () => [PERIOD]),
    fetchInternationalFormInfo: jest.fn()
};

beforeEach(() => {
    jest.clearAllMocks();
    useCacheStore.getState().clearCache();
    useSessionStore.setState({ session: session as unknown as Session });
});

describe("cache WebAurion", () => {
    it("lit WebAurion une fois, puis répond depuis le cache tant qu'il est récent", async () => {
        await expect(getUnavailabilityFormInfo()).resolves.toEqual(FORM);
        await expect(getUnavailabilityFormInfo()).resolves.toEqual(FORM);
        expect(session.fetchUnavailabilityFormInfo).toHaveBeenCalledTimes(1);
        expect(peekCache("unavailabilityForm")?.data).toEqual(FORM);
    });

    it("relit un cache trop ancien, ou sur demande", async () => {
        await getInternationalPeriods();
        // Cache vieux de 2 minutes (plus d'une minute pour les périodes)
        const entry = peekCache("internationalPeriods")!;
        useCacheStore.setState({
            entries: {
                internationalPeriods: {
                    ...entry,
                    fetchedAt: Date.now() - 120_000
                }
            }
        });
        await getInternationalPeriods();
        await getInternationalPeriods({ force: true });
        expect(session.fetchInternationalPeriods).toHaveBeenCalledTimes(3);
    });

    it("partage une lecture en cours entre préchargement et page", async () => {
        const first = getUnavailabilityFormInfo({ urgent: false });
        const second = getUnavailabilityFormInfo();
        await Promise.all([first, second]);
        expect(session.fetchUnavailabilityFormInfo).toHaveBeenCalledTimes(1);
    });

    it("précharge sans priorité, et seulement avec une session", async () => {
        prefetch(getUnavailabilityFormInfo);
        await Promise.resolve();
        expect(session.fetchUnavailabilityFormInfo).toHaveBeenCalledWith({
            urgent: false
        });

        useCacheStore.getState().clearCache();
        useSessionStore.setState({ session: null });
        session.fetchUnavailabilityFormInfo.mockClear();
        prefetch(getUnavailabilityFormInfo);
        expect(session.fetchUnavailabilityFormInfo).not.toHaveBeenCalled();
    });
});
