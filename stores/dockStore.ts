import { create } from "zustand";

// Visibilité du dock de navigation (état d'interface, jamais persisté)
type DockState = {
    visible: boolean;
    show: () => void;
    hide: () => void;
};

const useDockStore = create<DockState>()((set) => ({
    visible: true,
    show: () => set({ visible: true }),
    hide: () => set({ visible: false })
}));

export default useDockStore;
