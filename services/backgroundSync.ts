import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import useSettingsStore, {
    initializeSettingsStore
} from "@/stores/settingsStore";
import { initializeWebaurionStores } from "@/stores/webaurionStore";
import { syncInBackground } from "./syncService";
import { checkForAppUpdateInBackground } from "./appUpdates";
import { checkStoreUpdate } from "./storeUpdates";

// Tâche de fond : relit le planning et les notes quand l'app est fermée, pour
// notifier un cours déplacé ou une nouvelle note. Le système choisit le moment
// (au mieux toutes les 15 minutes environ, souvent moins sur iOS).
export const BACKGROUND_SYNC_TASK = "studysen-background-sync";
const MINIMUM_INTERVAL_MINUTES = 15;

// Modules natifs présents seulement dans les builds qui les incluent : sans
// eux (ancien client de développement, web), tout est désactivé sans planter.
const available =
    Platform.OS !== "web" &&
    !!requireOptionalNativeModule("ExpoTaskManager") &&
    !!requireOptionalNativeModule("ExpoBackgroundTask");
/* eslint-disable @typescript-eslint/no-require-imports */
const TaskManager: typeof import("expo-task-manager") | null = available
    ? require("expo-task-manager")
    : null;
const BackgroundTask: typeof import("expo-background-task") | null = available
    ? require("expo-background-task")
    : null;
/* eslint-enable @typescript-eslint/no-require-imports */

// Définie au chargement du module (exigence de TaskManager) : ce fichier est
// importé par la racine de l'app
if (TaskManager && BackgroundTask) {
    TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
        try {
            // App lancée en arrière-plan : réglages et données pas encore chargés
            if (!useSettingsStore.getState().isLoaded) {
                await Promise.all([
                    initializeSettingsStore(),
                    initializeWebaurionStores()
                ]);
            }
            // Mise à jour OTA téléchargée en silence (appliquée au prochain lancement) ;
            // nouvelle version sur les stores : notifiée, même app fermée
            await checkForAppUpdateInBackground();
            await checkStoreUpdate();
            const ok = await syncInBackground();
            return ok
                ? BackgroundTask.BackgroundTaskResult.Success
                : BackgroundTask.BackgroundTaskResult.Failed;
        } catch (error) {
            console.warn("Synchronisation en arrière-plan impossible :", error);
            return BackgroundTask.BackgroundTaskResult.Failed;
        }
    });
}

// Active la tâche (utilisateur connecté)
export async function enableBackgroundSync(): Promise<void> {
    if (!BackgroundTask) return;
    try {
        await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, {
            minimumInterval: MINIMUM_INTERVAL_MINUTES
        });
    } catch (error) {
        console.warn("Tâche de fond non enregistrée :", error);
    }
}

// Désactive la tâche (déconnexion)
export async function disableBackgroundSync(): Promise<void> {
    if (!BackgroundTask || !TaskManager) return;
    try {
        if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK)) {
            await BackgroundTask.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
        }
    } catch (error) {
        console.warn("Tâche de fond non retirée :", error);
    }
}
