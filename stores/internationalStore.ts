import { create } from "zustand";
import type {
    EventField,
    EventValues
} from "@/webAurion/utils/InternationalUtils";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";

const STORAGE_KEY = "international";

// Valeur gardée d'un champ : texte (ou valeur d'option), ou date au format ISO
type StoredValue = string | { date: string };

// Saisie en cours de « Partir à l'international », gardée jusqu'à l'envoi réussi
// (le justificatif n'est pas gardé : il faut le rejoindre)
export type InternationalDraft = {
    values: Record<string, StoredValue>; // par nom de champ WebAurion
    weeksEdited: boolean; // durée saisie à la main
    updatedAt: number;
};

type InternationalState = {
    draft: InternationalDraft | null;
    saveDraft: (values: EventValues, weeksEdited: boolean) => void;
    clearDraft: () => void;
};

const useInternationalStore = create<InternationalState>()((set) => ({
    draft: null,
    saveDraft: (values, weeksEdited) => {
        const stored: Record<string, StoredValue> = {};
        for (const [name, value] of Object.entries(values)) {
            if (value instanceof Date)
                stored[name] = { date: value.toISOString() };
            else if (value !== undefined) stored[name] = value;
        }
        const draft = { values: stored, weeksEdited, updatedAt: Date.now() };
        set({ draft });
        void saveStateToStorage(STORAGE_KEY, draft);
    },
    clearDraft: () => {
        set({ draft: null });
        void clearStateFromStorage(STORAGE_KEY);
    }
}));

// Valeurs du brouillon encore valables pour ce formulaire : champ toujours
// présent, même type, option toujours proposée
export function restoreDraftValues(
    draft: InternationalDraft,
    fields: EventField[]
): EventValues {
    const values: EventValues = {};
    for (const field of fields) {
        const stored = draft.values[field.name];
        if (stored === undefined) continue;
        if (field.kind === "date") {
            if (typeof stored !== "string") {
                const date = new Date(stored.date);
                if (!Number.isNaN(date.getTime())) values[field.name] = date;
            }
        } else if (typeof stored === "string") {
            if (
                field.kind !== "select" ||
                field.options.some((option) => option.value === stored)
            ) {
                values[field.name] = stored;
            }
        }
    }
    return values;
}

// Saisie identique (dates comparées à la milliseconde)
export function sameValues(a: EventValues, b: EventValues): boolean {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
        const x = a[key];
        const y = b[key];
        const left = x instanceof Date ? x.getTime() : (x ?? "");
        const right = y instanceof Date ? y.getTime() : (y ?? "");
        if (left !== right) return false;
    }
    return true;
}

export async function initializeInternationalStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (
        stored &&
        typeof stored === "object" &&
        stored.values &&
        typeof stored.values === "object"
    ) {
        useInternationalStore.setState({
            draft: {
                values: stored.values,
                weeksEdited: stored.weeksEdited === true,
                updatedAt:
                    typeof stored.updatedAt === "number" ? stored.updatedAt : 0
            }
        });
    }
}

export default useInternationalStore;
