import { create } from "zustand";
import type {
    Absence,
    AbsencesReport,
    Unavailability
} from "@/webAurion/utils/AbsenceUtils";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";

const STORAGE_KEY = "absences";

type StoredAbsences = {
    report: AbsencesReport | null;
    unavailability: Unavailability | null;
    // Absences déjà vues : seules les nouvelles déclenchent une notification.
    // null tant que la première lecture n'a pas eu lieu (rien n'est notifié alors).
    knownIds: string[] | null;
    lastFetched: number | null;
    // Absences justifiées depuis l'app, en attente de validation par l'ISEN :
    // plus de rappel pour elles, même si WebAurion les affiche encore « à justifier »
    submittedIds: string[];
};

type AbsencesState = StoredAbsences & {
    // Enregistre un relevé et renvoie les absences apparues depuis le précédent
    applyReport: (report: AbsencesReport) => Absence[];
    setUnavailability: (unavailability: Unavailability | null) => void;
    markSubmitted: (absenceId: string) => void;
    clearAbsences: () => void;
};

const EMPTY: StoredAbsences = {
    report: null,
    unavailability: null,
    knownIds: null,
    lastFetched: null,
    submittedIds: []
};

function persist(state: StoredAbsences) {
    const { report, unavailability, knownIds, lastFetched, submittedIds } =
        state;
    saveStateToStorage(STORAGE_KEY, {
        report,
        unavailability,
        knownIds,
        lastFetched,
        submittedIds
    });
}

const useAbsencesStore = create<AbsencesState>()((set, get) => ({
    ...EMPTY,
    applyReport: (report) => {
        const { knownIds } = get();
        const known = new Set(knownIds ?? []);
        const fresh =
            knownIds === null
                ? []
                : report.absences.filter((absence) => !known.has(absence.id));
        report.absences.forEach((absence) => known.add(absence.id));
        const next = {
            ...get(),
            report,
            knownIds: [...known],
            lastFetched: Date.now()
        };
        set(next);
        persist(next);
        return fresh;
    },
    setUnavailability: (unavailability) => {
        set({ unavailability });
        persist({ ...get(), unavailability });
    },
    markSubmitted: (absenceId) => {
        const submittedIds = [...new Set([...get().submittedIds, absenceId])];
        set({ submittedIds });
        persist({ ...get(), submittedIds });
    },
    clearAbsences: () => {
        set(EMPTY);
        clearStateFromStorage(STORAGE_KEY);
    }
}));

export async function initializeAbsencesStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        const { report, unavailability, knownIds, lastFetched, submittedIds } =
            stored as StoredAbsences;
        useAbsencesStore.setState({
            report: report && Array.isArray(report.absences) ? report : null,
            unavailability: unavailability ?? null,
            knownIds: Array.isArray(knownIds) ? knownIds : null,
            lastFetched: typeof lastFetched === "number" ? lastFetched : null,
            submittedIds: Array.isArray(submittedIds) ? submittedIds : []
        });
    }
}

export default useAbsencesStore;
