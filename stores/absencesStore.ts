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

// Saisie en cours d'une déclaration, gardée jusqu'à l'envoi réussi
// (le justificatif n'est pas gardé : il faut le rejoindre)
export type JustifyDraft = {
    start: string; // ISO
    end: string; // ISO
    reason: string;
    comment: string;
    evaluation?: boolean; // « Une évaluation est planifiée » cochée
    updatedAt: number;
};

type StoredAbsences = {
    report: AbsencesReport | null;
    // Déclarations d'indisponibilité, dans l'ordre de WebAurion (null : jamais lues)
    unavailabilities: Unavailability[] | null;
    // Absences déjà vues : seules les nouvelles déclenchent une notification.
    // null tant que la première lecture n'a pas eu lieu (rien n'est notifié alors).
    knownIds: string[] | null;
    lastFetched: number | null;
    // Absences justifiées depuis l'app, en attente de validation par l'ISEN :
    // plus de rappel pour elles, même si WebAurion les affiche encore « à justifier »
    submittedIds: string[];
    // Brouillons par absence (clé : id de l'absence, ou "new")
    drafts: Record<string, JustifyDraft>;
};

type AbsencesState = StoredAbsences & {
    // Enregistre un relevé et renvoie les absences apparues depuis le précédent
    applyReport: (report: AbsencesReport) => Absence[];
    setUnavailabilities: (unavailabilities: Unavailability[]) => void;
    markSubmitted: (absenceId: string | string[]) => void;
    saveDraft: (key: string, draft: JustifyDraft) => void;
    clearDraft: (key: string) => void;
    clearAbsences: () => void;
};

const EMPTY: StoredAbsences = {
    report: null,
    unavailabilities: null,
    knownIds: null,
    lastFetched: null,
    submittedIds: [],
    drafts: {}
};

function persist(state: StoredAbsences) {
    const {
        report,
        unavailabilities,
        knownIds,
        lastFetched,
        submittedIds,
        drafts
    } = state;
    saveStateToStorage(STORAGE_KEY, {
        report,
        unavailabilities,
        knownIds,
        lastFetched,
        submittedIds,
        drafts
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
    setUnavailabilities: (unavailabilities) => {
        set({ unavailabilities });
        persist({ ...get(), unavailabilities });
    },
    // Une absence, ou toutes celles couvertes par la période justifiée
    markSubmitted: (absenceId) => {
        const ids = Array.isArray(absenceId) ? absenceId : [absenceId];
        const submittedIds = [...new Set([...get().submittedIds, ...ids])];
        set({ submittedIds });
        persist({ ...get(), submittedIds });
    },
    saveDraft: (key, draft) => {
        const drafts = { ...get().drafts, [key]: draft };
        set({ drafts });
        persist({ ...get(), drafts });
    },
    clearDraft: (key) => {
        if (!(key in get().drafts)) return;
        const { [key]: _removed, ...drafts } = get().drafts;
        set({ drafts });
        persist({ ...get(), drafts });
    },
    clearAbsences: () => {
        set(EMPTY);
        clearStateFromStorage(STORAGE_KEY);
    }
}));

export async function initializeAbsencesStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        const {
            report,
            unavailabilities,
            knownIds,
            lastFetched,
            submittedIds,
            drafts
        } = stored as StoredAbsences;
        useAbsencesStore.setState({
            report: report && Array.isArray(report.absences) ? report : null,
            unavailabilities: Array.isArray(unavailabilities)
                ? unavailabilities
                : // Ancien format : seule la dernière déclaration était gardée
                  (stored as { unavailability?: Unavailability | null })
                        .unavailability
                  ? [
                        (stored as { unavailability: Unavailability })
                            .unavailability
                    ]
                  : null,
            knownIds: Array.isArray(knownIds) ? knownIds : null,
            lastFetched: typeof lastFetched === "number" ? lastFetched : null,
            submittedIds: Array.isArray(submittedIds) ? submittedIds : [],
            drafts: drafts && typeof drafts === "object" ? drafts : {}
        });
    }
}

export default useAbsencesStore;
