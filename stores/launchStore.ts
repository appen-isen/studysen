import { create } from "zustand";

// Relève du splash natif (LaunchScreen) : « done » une fois l'animation
// terminée. Les écrans qui s'affichent ensuite peuvent l'attendre pour jouer
// leur propre animation d'entrée (la page de connexion monte depuis le bas).
type LaunchState = {
    done: boolean;
    finish: () => void;
};

const useLaunchStore = create<LaunchState>()((set) => ({
    done: false,
    finish: () => set({ done: true })
}));

export default useLaunchStore;
