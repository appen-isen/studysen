import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
    announceAppUpdate,
    applyAppUpdate,
    checkForAppUpdate,
    updatesEnabled
} from "@/services/appUpdates";

type UpdatesState = {
    isUpdatePending: boolean;
    downloadedUpdateId: string | null;
    isStartupProcedureRunning: boolean;
    isBusy: boolean;
};

const IDLE: UpdatesState = {
    isUpdatePending: false,
    downloadedUpdateId: null,
    isStartupProcedureRunning: false,
    isBusy: false
};

// État natif d'expo-updates (téléchargements du démarrage, du premier plan ou de la
// tâche de fond). Sans le module natif (web, Expo Go, tests) : jamais de mise à jour.
const useUpdates: typeof import("expo-updates").useUpdates | null =
    Platform.OS !== "web" && requireOptionalNativeModule("ExpoUpdates")
        ? // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-updates").useUpdates
        : null;

const useUpdatesState: () => UpdatesState = useUpdates
    ? () => {
          const state = useUpdates();
          return {
              isUpdatePending: state.isUpdatePending,
              downloadedUpdateId:
                  state.downloadedUpdate?.updateId ??
                  (state.downloadedUpdate ? "rollback" : null),
              isStartupProcedureRunning: state.isStartupProcedureRunning,
              isBusy: state.isChecking || state.isDownloading
          };
      }
    : () => IDLE;

// Une nouvelle version est-elle téléchargée et prête ? Le bouton « Mettre à jour »
// s'affiche tant qu'elle n'est pas appliquée : après le redémarrage, l'app tourne
// sur cette version et l'état repart à zéro.
export function useAppUpdate() {
    const { isUpdatePending } = useUpdatesState();
    const [isApplying, setApplying] = useState(false);

    const apply = useCallback(async () => {
        setApplying(true);
        try {
            await applyAppUpdate();
        } catch (error) {
            console.warn(
                "Redémarrage sur la nouvelle version impossible :",
                error
            );
            setApplying(false);
        }
    }, []);

    return {
        isReady: updatesEnabled() && isUpdatePending,
        isApplying,
        apply
    };
}

// À monter une seule fois (racine de l'app) : vérifie au lancement et à chaque retour
// au premier plan, et notifie chaque nouvelle version téléchargée.
export function useAppUpdateWatcher() {
    const { downloadedUpdateId, isStartupProcedureRunning, isBusy } =
        useUpdatesState();

    // Vérification au lancement (après celle, automatique, du démarrage natif)
    useEffect(() => {
        if (isStartupProcedureRunning || isBusy) return;
        void checkForAppUpdate();
        // Uniquement à la fin du démarrage natif
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isStartupProcedureRunning]);

    // Retour au premier plan : nouvelle vérification (limitée dans le temps)
    useEffect(() => {
        const subscription = AppState.addEventListener("change", (next) => {
            if (next === "active") void checkForAppUpdate();
        });
        return () => subscription.remove();
    }, []);

    // Nouvelle version téléchargée (quel que soit le chemin) : une notification
    useEffect(() => {
        if (downloadedUpdateId && updatesEnabled()) {
            void announceAppUpdate(downloadedUpdateId);
        }
    }, [downloadedUpdateId]);
}
