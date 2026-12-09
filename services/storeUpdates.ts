import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { create } from "zustand";
import { loadStateFromStorage, saveStateToStorage } from "@/stores/storage";
import { notifyStoreUpdate } from "@/utils/notificationConfig";

// Nouvelle version publiée sur l'App Store / le Play Store (changement natif) :
// contrairement aux mises à jour OTA, elle demande une action de l'utilisateur.
// Notification (une fois par version) et bouton « Mettre à jour » dans le menu,
// visible jusqu'à l'installation.
//
// Module natif expo-in-app-updates : Google Play In-App Updates sur Android,
// version publiée sur l'App Store (itunes.apple.com/lookup) sur iOS.
// Absent d'un build (ancien binaire, web, Expo Go, tests) : tout est inactif.

type StoreUpdateInfo = {
    updateAvailable: boolean;
    // iOS : numéro de version ; Android : versionCode
    storeVersion?: string | null;
    updateInProgress?: boolean;
};

type InAppUpdatesModule = {
    checkForUpdate(): Promise<StoreUpdateInfo>;
    // Android : 0 = flexible, 1 = immédiate ; ignoré sur iOS (page App Store)
    startUpdate(updateType?: number): Promise<boolean>;
};

const InAppUpdates: InAppUpdatesModule | null =
    Platform.OS === "web"
        ? null
        : requireOptionalNativeModule<InAppUpdatesModule>("ExpoInAppUpdates");

// Mise à jour immédiate de Google Play : écran officiel qui télécharge,
// installe et relance l'app
const ANDROID_IMMEDIATE_UPDATE = 1;
// Dernière version annoncée par notification : une seule notification par version
const NOTIFIED_KEY = "notifiedStoreVersion";
// Au premier plan, pas plus d'une vérification par heure
const MIN_CHECK_INTERVAL_MS = 60 * 60 * 1000;

type StoreUpdateState = {
    available: boolean;
    storeVersion: string | null;
};

export const useStoreUpdateStore = create<StoreUpdateState>()(() => ({
    available: false,
    storeVersion: null
}));

let lastCheckAt = 0;
let inFlight: Promise<boolean> | null = null;

export function storeUpdatesSupported(): boolean {
    return !!InAppUpdates && !__DEV__;
}

// Interroge le store. Renvoie true si une nouvelle version y est publiée.
// Ne bloque jamais : une erreur (hors ligne, app absente du store) est ignorée.
export function checkStoreUpdate({
    force = false
}: { force?: boolean } = {}): Promise<boolean> {
    if (!InAppUpdates || !storeUpdatesSupported()) {
        return Promise.resolve(false);
    }
    if (inFlight) return inFlight;
    if (!force && Date.now() - lastCheckAt < MIN_CHECK_INTERVAL_MS) {
        return Promise.resolve(useStoreUpdateStore.getState().available);
    }
    lastCheckAt = Date.now();
    const module = InAppUpdates;
    inFlight = (async () => {
        try {
            const info = await module.checkForUpdate();
            const available = info.updateAvailable === true;
            const storeVersion = info.storeVersion ?? null;
            useStoreUpdateStore.setState({ available, storeVersion });
            if (available) await announceStoreUpdate(storeVersion ?? "store");
            return available;
        } catch (error) {
            if (__DEV__) console.warn("Version du store illisible :", error);
            return useStoreUpdateStore.getState().available;
        } finally {
            inFlight = null;
        }
    })();
    return inFlight;
}

// Notifie une nouvelle version du store, une seule fois par version
async function announceStoreUpdate(version: string): Promise<void> {
    const notified = await loadStateFromStorage(NOTIFIED_KEY);
    if (notified === version) return;
    await saveStateToStorage(NOTIFIED_KEY, version);
    await notifyStoreUpdate();
}

// Lance l'installation : écran Google Play sur Android, page App Store sur iOS
export async function startStoreUpdate(): Promise<boolean> {
    if (!InAppUpdates) return false;
    return Platform.OS === "android"
        ? InAppUpdates.startUpdate(ANDROID_IMMEDIATE_UPDATE)
        : InAppUpdates.startUpdate();
}
