import { create } from "zustand";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";

const STORAGE_KEY = "notificationsInbox";
// Historique court : les plus anciennes sont oubliées
const MAX_ITEMS = 50;

export type InboxItem = {
    key: string; // identifiant de la notification + date de réception
    title: string;
    body: string;
    date: number; // réception (ms)
    url: string | null; // page ouverte au toucher
};

type InboxState = {
    items: InboxItem[];
    add: (items: InboxItem[]) => void;
    clear: () => void;
};

const useNotificationsInbox = create<InboxState>()((set, get) => ({
    items: [],
    // Ajoute sans doublon (une même notification peut arriver par plusieurs chemins)
    add: (incoming) => {
        const known = new Set(get().items.map((item) => item.key));
        const fresh = incoming.filter(
            (item) => item.title && !known.has(item.key)
        );
        if (!fresh.length) return;
        const items = [...fresh, ...get().items]
            .sort((a, b) => b.date - a.date)
            .slice(0, MAX_ITEMS);
        set({ items });
        saveStateToStorage(STORAGE_KEY, items);
    },
    clear: () => {
        set({ items: [] });
        clearStateFromStorage(STORAGE_KEY);
    }
}));

export async function initializeNotificationsInbox() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (Array.isArray(stored)) {
        useNotificationsInbox.setState({
            items: stored.filter(
                (item): item is InboxItem =>
                    item &&
                    typeof item.key === "string" &&
                    typeof item.date === "number"
            )
        });
    }
}

export default useNotificationsInbox;
