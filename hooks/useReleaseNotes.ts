import { useCallback } from "react";
import { useRouter } from "expo-router";
import {
    pendingReleaseNotes,
    setLaunchReleaseNotes
} from "@/services/releaseNotes";
import { getStartupRoute } from "@/services/startup";
import useSettingsStore from "@/stores/settingsStore";

// Délai après la fin de l'écran de lancement : la redirection vers l'accueil
// (et une éventuelle page ouverte par notification) est déjà faite
const OPEN_DELAY_MS = 400;

// Ouvre la fiche « Nouveautés » une fois l'écran de lancement terminé, au
// premier lancement après une mise à jour (étudiant connecté, réglage actif)
export function useReleaseNotesOnLaunch() {
    const router = useRouter();
    return useCallback(() => {
        const notes = pendingReleaseNotes({
            loggedIn: getStartupRoute() === "/(tabs)",
            enabled: useSettingsStore.getState().settings.showReleaseNotes
        });
        if (notes.length === 0) return;
        setLaunchReleaseNotes(notes);
        setTimeout(
            () =>
                router.push({
                    pathname: "/whats-new",
                    params: { from: "launch" }
                }),
            OPEN_DELAY_MS
        );
    }, [router]);
}
