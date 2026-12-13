import { create } from "zustand";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";
import type { Campus, StudentProfile } from "@/utils/studentProfile";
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
    // Groupes lus sur « Mes inscriptions » (« A2N 2026-2027 · PROMOTION »),
    // joints aux signalements de bug pour comprendre une promo mal détectée.
    // Noms de groupes seulement, rien de personnel.
    registrationGroups?: string[];
    // Promotions de l'année quand l'étudiant en a plusieurs (A3 et FISA3) :
    // il choisit la sienne. Son choix l'emporte toujours sur la détection.
    promoChoices?: StudentProfile[];
    chosenPromo?: StudentProfile;
    // Civilité WebAurion, pour la silhouette par défaut ("unknown" : non affichée)
    gender?: ProfileGender;
    updatedAt?: number;
};

type ProfileState = StoredProfile & {
    setProfile: (
        profile: Omit<StoredProfile, "updatedAt" | "chosenPromo">
    ) => void;
    choosePromo: (promo: StudentProfile) => void;
    clearProfile: () => void;
};

const STORAGE_KEY = "profile";

// Champs enregistrés sur le téléphone (sans les fonctions du store)
function storedProfile(state: StoredProfile): StoredProfile {
    return {
        photo: state.photo,
        promo: state.promo,
        campus: state.campus,
        schoolYear: state.schoolYear,
        registrationGroups: state.registrationGroups,
        promoChoices: state.promoChoices,
        chosenPromo: state.chosenPromo,
        gender: state.gender,
        updatedAt: state.updatedAt
    };
}

function isStudentProfile(value: unknown): value is StudentProfile {
    return (
        !!value &&
        typeof value === "object" &&
        typeof (value as StudentProfile).promo === "string"
    );
}

const useProfileStore = create<ProfileState>()((set, get) => ({
    setProfile: ({
        photo,
        promo,
        campus,
        schoolYear,
        registrationGroups,
        promoChoices,
        gender
    }) => {
        // On garde l'ancienne valeur si une information n'a pas pu être lue
        const next: StoredProfile = {
            photo: photo ?? get().photo,
            promo: promo ?? get().promo,
            campus: campus ?? get().campus,
            schoolYear: schoolYear ?? get().schoolYear,
            registrationGroups: registrationGroups ?? get().registrationGroups,
            promoChoices: promoChoices ?? get().promoChoices,
            chosenPromo: get().chosenPromo,
            gender: gender ?? get().gender,
            updatedAt: Date.now()
        };
        set(next);
        saveStateToStorage(STORAGE_KEY, next);
    },
    choosePromo: (promo) => {
        set({ chosenPromo: promo });
        saveStateToStorage(STORAGE_KEY, storedProfile(get()));
    },
    clearProfile: () => {
        set({
            photo: undefined,
            promo: undefined,
            campus: undefined,
            schoolYear: undefined,
            registrationGroups: undefined,
            promoChoices: undefined,
            chosenPromo: undefined,
            gender: undefined,
            updatedAt: undefined
        });
        clearStateFromStorage(STORAGE_KEY);
    }
}));

export async function initializeProfileStore() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        const {
            photo,
            promo,
            campus,
            schoolYear,
            registrationGroups,
            promoChoices,
            chosenPromo,
            gender,
            updatedAt
        } = stored as StoredProfile;
        useProfileStore.setState({
            photo:
                typeof photo === "string" && photo.startsWith("data:image/")
                    ? photo
                    : undefined,
            promo: typeof promo === "string" ? promo : undefined,
            campus: typeof campus === "string" ? (campus as Campus) : undefined,
            schoolYear: typeof schoolYear === "string" ? schoolYear : undefined,
            registrationGroups:
                Array.isArray(registrationGroups) &&
                registrationGroups.every((group) => typeof group === "string")
                    ? registrationGroups
                    : undefined,
            promoChoices: Array.isArray(promoChoices)
                ? promoChoices.filter(isStudentProfile)
                : undefined,
            chosenPromo: isStudentProfile(chosenPromo)
                ? chosenPromo
                : undefined,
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
