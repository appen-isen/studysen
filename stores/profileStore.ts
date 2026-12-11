import { create } from "zustand";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";
import { Campus } from "@/utils/studentProfile";
import type { ProfileGender } from "@/utils/avatar";

// Photo et civilité WebAurion ("Mes informations personnelles"), promo et campus
// officiels ("Mes inscriptions de l'année en cours"). Aucun email, téléphone,
// adresse ni information sur les parents n'est lu ou gardé.
// Seules ces informations sont gardées sur le téléphone ; effacées à la déconnexion.
type StoredProfile = {
    photo?: string; // data URI (image téléchargée avec la session)
    promo?: string; // "" = cherché mais non trouvé (évite de re-scraper à chaque synchro)
    campus?: Campus;
    schoolYear?: string;
    // Civilité WebAurion, pour la silhouette par défaut ("unknown" : non affichée)
    gender?: ProfileGender;
    updatedAt?: number;
};

type ProfileState = StoredProfile & {
    setProfile: (profile: Omit<StoredProfile, "updatedAt">) => void;
    clearProfile: () => void;
};

const STORAGE_KEY = "profile";

const useProfileStore = create<ProfileState>()((set, get) => ({
    setProfile: ({ photo, promo, campus, schoolYear, gender }) => {
        // On garde l'ancienne valeur si une information n'a pas pu être lue
        const next: StoredProfile = {
            photo: photo ?? get().photo,
            promo: promo ?? get().promo,
            campus: campus ?? get().campus,
            schoolYear: schoolYear ?? get().schoolYear,
            gender: gender ?? get().gender,
            updatedAt: Date.now()
        };
        set(next);
        saveStateToStorage(STORAGE_KEY, next);
    },
    clearProfile: () => {
        set({
            photo: undefined,
            promo: undefined,
            campus: undefined,
            schoolYear: undefined,
            gender: undefined,
            updatedAt: undefined
        });
        clearStateFromStorage(STORAGE_KEY);
    }
}));

export async function initializeProfileStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        const { photo, promo, campus, schoolYear, gender, updatedAt } =
            stored as StoredProfile;
        useProfileStore.setState({
            photo:
                typeof photo === "string" && photo.startsWith("data:image/")
                    ? photo
                    : undefined,
            promo: typeof promo === "string" ? promo : undefined,
            campus: typeof campus === "string" ? (campus as Campus) : undefined,
            schoolYear: typeof schoolYear === "string" ? schoolYear : undefined,
            gender:
                gender === "male" || gender === "female" || gender === "unknown"
                    ? gender
                    : undefined,
            updatedAt: typeof updatedAt === "number" ? updatedAt : undefined
        });
        // Email personnel enregistré par une ancienne version : effacé du téléphone
        if ("email" in stored) {
            const { email: _email, ...rest } = stored as Record<
                string,
                unknown
            >;
            saveStateToStorage(STORAGE_KEY, rest);
        }
    }
}

export default useProfileStore;
