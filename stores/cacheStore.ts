import { create } from "zustand";
import type { UnavailabilityFormInfo } from "@/webAurion/utils/AbsenceUtils";
import type {
    EventFormInfo,
    InternationalPeriod
} from "@/webAurion/utils/InternationalUtils";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";

const STORAGE_KEY = "webaurionCache";

// Données WebAurion gardées sur le téléphone pour un affichage immédiat :
// la page montre la dernière version connue, puis la met à jour en fond.
export type CacheEntries = {
    unavailabilityForm: UnavailabilityFormInfo;
    internationalForm: EventFormInfo;
    internationalPeriods: InternationalPeriod[];
};
export type CacheKey = keyof CacheEntries;

type Entry<K extends CacheKey> = { data: CacheEntries[K]; fetchedAt: number };
type Entries = { [K in CacheKey]?: Entry<K> };

type CacheState = {
    entries: Entries;
    put: <K extends CacheKey>(key: K, data: CacheEntries[K]) => void;
    clearCache: () => void;
};

const useCacheStore = create<CacheState>()((set, get) => ({
    entries: {},
    put: (key, data) => {
        const entries = {
            ...get().entries,
            [key]: { data, fetchedAt: Date.now() }
        };
        set({ entries });
        void saveStateToStorage(STORAGE_KEY, entries);
    },
    clearCache: () => {
        set({ entries: {} });
        void clearStateFromStorage(STORAGE_KEY);
    }
}));

// Dernière version connue (null si jamais lue)
export function peekCache<K extends CacheKey>(key: K): Entry<K> | null {
    return (
        (useCacheStore.getState().entries[key] as Entry<K> | undefined) ?? null
    );
}

export async function initializeCacheStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        useCacheStore.setState({ entries: stored as Entries });
    }
}

export default useCacheStore;
