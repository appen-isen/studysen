import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { loadStateFromStorage, saveStateToStorage } from "@/stores/storage";
import { notifyAppUpdateReady } from "@/utils/notificationConfig";

// Mises à jour OTA (EAS Update) : le JavaScript publié avec `eas update` est
// téléchargé en arrière-plan, puis appliqué par un simple redémarrage de l'app,
// sans repasser par les stores. Seules les mises à jour compatibles avec le
// binaire installé arrivent (runtimeVersion = empreinte du code natif).

// Module natif absent sur le web, dans Expo Go ou un ancien client : tout est inactif
const Updates: typeof import("expo-updates") | null =
    Platform.OS !== "web" && requireOptionalNativeModule("ExpoUpdates")
        ? // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-updates")
        : null;

// Dernière mise à jour annoncée par notification : une seule notification par version
const NOTIFIED_KEY = "notifiedAppUpdateId";
// Au premier plan, pas plus d'une vérification par quart d'heure
const MIN_CHECK_INTERVAL_MS = 15 * 60 * 1000;

let lastCheckAt = 0;
let inFlight: Promise<string | null> | null = null;

// Mises à jour actives (build de production ou de preview, pas en développement)
export function updatesEnabled(): boolean {
    return !!Updates?.isEnabled && !__DEV__;
}

// Identifiant de la version actuellement exécutée (null : version embarquée inconnue)
export function runningUpdateId(): string | null {
    return Updates?.updateId ?? null;
}

// Vérifie puis télécharge une nouvelle version. Renvoie son identifiant une fois
// téléchargée, sinon null. Ne bloque jamais : une erreur réseau est ignorée,
// la vérification suivante réessaiera.
export function checkForAppUpdate({
    force = false
}: { force?: boolean } = {}): Promise<string | null> {
    if (!Updates || !updatesEnabled()) return Promise.resolve(null);
    if (inFlight) return inFlight;
    if (!force && Date.now() - lastCheckAt < MIN_CHECK_INTERVAL_MS) {
        return Promise.resolve(null);
    }
    lastCheckAt = Date.now();
    const updates = Updates;
    inFlight = (async () => {
        try {
            const check = await updates.checkForUpdateAsync();
            if (!check.isAvailable) return null;
            const fetched = await updates.fetchUpdateAsync();
            if (!fetched.isNew && !fetched.isRollBackToEmbedded) return null;
            return fetched.manifest?.id ?? "rollback";
        } catch (error) {
            if (__DEV__) console.warn("Mise à jour OTA impossible :", error);
            return null;
        } finally {
            inFlight = null;
        }
    })();
    return inFlight;
}

// Notifie une version téléchargée, une seule fois par identifiant
export async function announceAppUpdate(updateId: string): Promise<void> {
    if (!updateId || updateId === runningUpdateId()) return;
    const notified = await loadStateFromStorage(NOTIFIED_KEY);
    if (notified === updateId) return;
    await saveStateToStorage(NOTIFIED_KEY, updateId);
    await notifyAppUpdateReady();
}

// Tâche de fond : télécharge la nouvelle version et prévient l'utilisateur.
// Au prochain lancement, l'app démarre directement sur cette version.
export async function checkForAppUpdateInBackground(): Promise<void> {
    const updateId = await checkForAppUpdate({ force: true });
    if (updateId) await announceAppUpdate(updateId);
}

// Redémarre l'app sur la version téléchargée
export async function applyAppUpdate(): Promise<void> {
    if (!Updates) return;
    await Updates.reloadAsync();
}
