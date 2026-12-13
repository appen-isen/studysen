import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

// Mises à jour OTA (EAS Update) : le JavaScript publié avec `eas update` est
// téléchargé en arrière-plan puis appliqué sans aucune action de l'utilisateur
// (au prochain lancement, ou au retour dans l'app après une longue absence :
// voir hooks/useAppUpdate.ts). Seules les mises à jour compatibles avec le
// binaire installé arrivent (runtimeVersion = empreinte du code natif).
// Les nouvelles versions des stores, elles, demandent une action de l'utilisateur.

// Module natif absent sur le web, dans Expo Go ou un ancien client : tout est inactif
const Updates: typeof import("expo-updates") | null =
    Platform.OS !== "web" && requireOptionalNativeModule("ExpoUpdates")
        ? // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-updates")
        : null;

// Au premier plan, pas plus d'une vérification par quart d'heure
const MIN_CHECK_INTERVAL_MS = 15 * 60 * 1000;

let lastCheckAt = 0;
let inFlight: Promise<string | null> | null = null;

// Identifiant court (8 caractères) de la mise à jour en cours d'exécution, le
// même que dans le tableau de bord EAS. null : code d'origine du binaire
// (aucune mise à jour téléchargée), développement ou module absent.
export function currentUpdateShortId(): string | null {
    if (!Updates || Updates.isEmbeddedLaunch || !Updates.updateId) return null;
    return Updates.updateId.replace(/-/g, "").slice(0, 8);
}

// Version affichée : « 1.9.0 », ou « 1.9.0 (3f8a2c1d) » avec une mise à jour
export function appVersionLabel(version: string | null): string | null {
    if (!version) return null;
    const update = currentUpdateShortId();
    return update ? `${version} (${update})` : version;
}

// Mises à jour actives (build de production ou de preview, pas en développement)
export function updatesEnabled(): boolean {
    return !!Updates?.isEnabled && !__DEV__;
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

// Tâche de fond : télécharge la nouvelle version, en silence.
// Au prochain lancement, l'app démarre directement sur cette version.
export async function checkForAppUpdateInBackground(): Promise<void> {
    await checkForAppUpdate({ force: true });
}

// Redémarre l'app sur la version téléchargée
export async function applyAppUpdate(): Promise<void> {
    if (!Updates) return;
    await Updates.reloadAsync();
}
