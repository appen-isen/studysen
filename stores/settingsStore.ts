import { create } from "zustand";
import type { AvatarStyle } from "@/utils/avatar";
import { isAccentColor, type AccentColor } from "@/constants/tokens";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";

// Liste des campus
export const CAMPUS = ["Nantes", "Brest", "Caen", "Rennes", "Paris"] as const;

export type NotificationDelay = "5min" | "15min" | "30min" | "1h";

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function isThemePreference(value: unknown): value is ThemePreference {
    return THEME_PREFERENCES.includes(value as ThemePreference);
}

type Settings = {
    campus: (typeof CAMPUS)[number];
    username: string;
    // Masque la photo WebAurion (affichage seulement : elle reste synchronisée)
    hideProfilePhoto: boolean;
    // Silhouette sans photo : automatique (civilité WebAurion), homme, femme, neutre
    avatarStyle: AvatarStyle;
    notificationsEnabled: boolean;
    notificationsDelay: NotificationDelay;
    clubsNotifications: boolean;
    // Notification quand une nouvelle absence apparaît sur WebAurion
    absenceNotifications: boolean;
    // Notification quand une nouvelle note apparaît sur WebAurion
    noteNotifications: boolean;
    // Notification quand un cours change sur WebAurion (horaire, salle, ajout, retrait)
    planningNotifications: boolean;
    // Rappels 48 h et 12 h avant la fin du délai de justification (72 h)
    absenceReminders: boolean;
    // Vœux de Noël et du Nouvel An (notifications locales)
    seasonalGreetings: boolean;
    // Chapeau de Noël et flocons pendant les fêtes
    seasonalDecorations: boolean;
    // Masque le détail des absences à l'écran (confidentialité)
    hideAbsences: boolean;
    deviceId: string;
    theme: ThemePreference;
    // Version de la règle du thème par défaut (voir migrateTheme)
    themeVersion: number;
    // Couleur des boutons et éléments actifs (« neutral » : noir et blanc)
    accentColor: AccentColor;
    // Onglet Profil dans la barre de navigation (sinon dans le panneau latéral)
    profileInDock: boolean;
    // Fiche « Nouveautés » au premier lancement après une mise à jour
    showReleaseNotes: boolean;
};

// Thème par défaut d'une nouvelle installation : clair.
// Le thème déjà choisi par un utilisateur n'est jamais modifié ; les réglages
// d'anciennes versions reçoivent seulement le numéro de version à jour.
export const THEME_VERSION = 2;

type SettingsState = {
    settings: Settings;
    isLoaded: boolean; // Réglages restaurés depuis le stockage (non persisté)
    setSettings: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
    clearSettings: () => void;
};

// Paramètres par défaut de l'application
function getDefaultSettings(): Settings {
    return {
        campus: "Nantes",
        username: "",
        hideProfilePhoto: false,
        avatarStyle: "auto",
        notificationsEnabled: true,
        notificationsDelay: "15min",
        clubsNotifications: true,
        absenceNotifications: true,
        noteNotifications: true,
        planningNotifications: true,
        absenceReminders: true,
        seasonalGreetings: true,
        seasonalDecorations: true,
        hideAbsences: false,
        deviceId: "",
        theme: "light",
        themeVersion: THEME_VERSION,
        accentColor: "neutral",
        profileInDock: true,
        showReleaseNotes: true
    };
}

// Gestion des réglages de l'application
const useSettingsStore = create<SettingsState>()((set) => ({
    settings: getDefaultSettings(), // Paramètres par défaut de l'application
    isLoaded: false,
    setSettings: (key, value) => {
        set((state) => {
            const updatedSettings = { ...state.settings, [key]: value };
            saveStateToStorage("settings", updatedSettings); // On sauvegarde les réglages dans le stockage
            return { settings: updatedSettings };
        });
    }, // Modifie les réglages
    clearSettings: () => {
        set({ settings: getDefaultSettings() });
        clearStateFromStorage("settings");
    } // Réinitialise les réglages
}));

// On charge les stores depuis le stockage
export async function initializeSettingsStore() {
    try {
        const initialSettingsState = await loadStateFromStorage("settings");

        // On ignore une valeur corrompue (tableau, chaîne, nombre...)
        if (
            initialSettingsState &&
            typeof initialSettingsState === "object" &&
            !Array.isArray(initialSettingsState)
        ) {
            //On ajoute la valeur par défaut pour les paramètres non enregistrés
            const settings = {
                ...getDefaultSettings(),
                ...initialSettingsState
            };
            // Version lue sur l'objet enregistré, avant fusion : le thème choisi
            // est conservé, seul le numéro de version est mis à jour
            const needsThemeMigration =
                initialSettingsState.themeVersion !== THEME_VERSION;
            if (needsThemeMigration) {
                settings.themeVersion = THEME_VERSION;
            }
            // Un thème invalide ne doit jamais atteindre l'interface
            if (!isThemePreference(settings.theme)) {
                settings.theme = getDefaultSettings().theme;
            }
            // Idem pour la couleur d'accentuation
            if (!isAccentColor(settings.accentColor)) {
                settings.accentColor = getDefaultSettings().accentColor;
            }
            useSettingsStore.setState({ settings: settings });
            if (needsThemeMigration) {
                await saveStateToStorage("settings", settings);
            }
        }
    } catch (e) {
        console.error("Failed to restore settings, using defaults", e);
    } finally {
        // Même en cas d'échec du stockage, l'application démarre avec les valeurs par défaut
        useSettingsStore.setState({ isLoaded: true });
    }
}

// On transforme un nom de campus en ID
export function campusToId(campus: (typeof CAMPUS)[number]): number {
    switch (campus) {
        case "Nantes":
            return 1;
        case "Brest":
            return 2;
        case "Caen":
            return 3;
        case "Rennes":
            return 4;
        case "Paris":
            return 5;
        default:
            return 1;
    }
}

export default useSettingsStore;
