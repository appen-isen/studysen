import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
    applyAppUpdate,
    checkForAppUpdate,
    updatesEnabled
} from "@/services/appUpdates";
import {
    checkStoreUpdate,
    startStoreUpdate,
    useStoreUpdateStore
} from "@/services/storeUpdates";

// Absence minimale avant d'appliquer une mise à jour au retour dans l'app.

export const APPLY_AFTER_BACKGROUND_MS = 10 * 60 * 1000;

type UpdatesState = {
    isUpdatePending: boolean;
    isStartupProcedureRunning: boolean;
    isBusy: boolean;
};

const IDLE: UpdatesState = {
    isUpdatePending: false,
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
              isStartupProcedureRunning: state.isStartupProcedureRunning,
              isBusy: state.isChecking || state.isDownloading
          };
      }
    : () => IDLE;

// À monter une seule fois (racine de l'app). Mises à jour OTA sans action de
// l'utilisateur : vérification au lancement et au retour au premier plan,
// téléchargement en silence, application au prochain lancement ou au retour
// dans l'app après une longue absence.
export function useAppUpdateWatcher() {
    const { isUpdatePending, isStartupProcedureRunning, isBusy } =
        useUpdatesState();
    // Lu par l'écouteur d'AppState (créé une seule fois)
    const pendingRef = useRef(isUpdatePending);
    useEffect(() => {
        pendingRef.current = isUpdatePending;
    }, [isUpdatePending]);

    // Nouvelle version sur les stores : vérifiée au lancement
    useEffect(() => {
        void checkStoreUpdate({ force: true });
    }, []);

    // Vérification au lancement (après celle, automatique, du démarrage natif)
    useEffect(() => {
        if (isStartupProcedureRunning || isBusy) return;
        void checkForAppUpdate();
        // Uniquement à la fin du démarrage natif
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isStartupProcedureRunning]);

    useEffect(() => {
        let backgroundSince: number | null = null;
        const subscription = AppState.addEventListener("change", (next) => {
            if (next === "background") {
                backgroundSince = Date.now();
                return;
            }
            if (next !== "active") return;
            const away =
                backgroundSince === null ? 0 : Date.now() - backgroundSince;
            backgroundSince = null;
            // Version déjà téléchargée et longue absence : on l'applique
            // (l'utilisateur revient comme après un nouveau lancement)
            if (
                updatesEnabled() &&
                pendingRef.current &&
                away >= APPLY_AFTER_BACKGROUND_MS
            ) {
                applyAppUpdate().catch((error) =>
                    console.warn("Mise à jour OTA non appliquée :", error)
                );
                return;
            }
            // Sinon, nouvelles vérifications (limitées dans le temps)
            void checkForAppUpdate();
            void checkStoreUpdate();
        });
        return () => subscription.remove();
    }, []);
}

// Nouvelle version sur les stores : bouton « Mettre à jour » du menu, visible
// jusqu'à l'installation (l'app relancée sur la nouvelle version ne la voit plus)
export function useStoreUpdate() {
    const isAvailable = useStoreUpdateStore((state) => state.available);
    const [isStarting, setStarting] = useState(false);

    const start = useCallback(async () => {
        setStarting(true);
        try {
            await startStoreUpdate();
        } catch (error) {
            console.warn("Mise à jour depuis le store impossible :", error);
        } finally {
            setStarting(false);
        }
    }, []);

    return { isAvailable, isStarting, start };
}
