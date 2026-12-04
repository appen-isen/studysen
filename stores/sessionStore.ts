import Session from "@/webAurion/api/Session";
import { create } from "zustand";

type SessionState = {
    session: Session | null;
    setSession: (session: Session) => void;
    clearSession: () => void;
};
// Gestion de la session utilisateur
const useSessionStore = create<SessionState>((set) => ({
    session: null, // Etat de la session initialisé à null
    setSession: (session) => {
        try {
            if (typeof window !== "undefined")
                window.sessionStorage.setItem(
                    "studysen:mode",
                    session.isDemo() ? "demo" : "real"
                );
        } catch {}
        set({ session });
    }, // Modifie l'état de la session
    clearSession: () => {
        try {
            if (typeof window !== "undefined")
                window.sessionStorage.removeItem("studysen:mode");
        } catch {}
        set({ session: null });
    } // Supprime la session
}));

export default useSessionStore;
