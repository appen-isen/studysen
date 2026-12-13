import { getSecureStoreItem } from "@/stores/secureStore";
import useProfileStore from "@/stores/profileStore";
import useSettingsStore from "@/stores/settingsStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import {
    currentSchoolYear,
    getStudentProfile,
    type PromoSource
} from "@/utils/studentProfile";
import { useEffect, useMemo, useState } from "react";

// Identifiant ENT enregistré à la connexion (ex. "p_nom"), lu dans le stockage sécurisé
export function useLoginId() {
    const [loginId, setLoginId] = useState<string | null>(null);
    useEffect(() => {
        let active = true;
        getSecureStoreItem("username").then((value) => {
            if (active) setLoginId(value?.trim() || null);
        });
        return () => {
            active = false;
        };
    }, []);
    return loginId;
}

// Promos proposées cette année et choix de l'étudiant. Le choix ne compte que
// s'il fait toujours partie des promos de l'année en cours.
export function usePromoChoice() {
    const choices = useProfileStore((state) => state.promoChoices);
    const chosen = useProfileStore((state) => state.chosenPromo);
    const year = currentSchoolYear();
    const current = (choices ?? []).filter(
        (choice) => !choice.schoolYear || choice.schoolYear === year
    );
    const valid = current.find(
        (choice) =>
            !!chosen &&
            choice.promo === chosen.promo &&
            (choice.campus ?? null) === (chosen.campus ?? null)
    );
    return {
        // Au moins deux promos : la question a un sens
        choices: current.length > 1 ? current : [],
        chosen: valid ?? null,
        // Obligatoire tant qu'aucun choix valable pour l'année en cours
        shouldAsk: current.length > 1 && !valid
    };
}

// Identité de l'étudiant : nom WebAurion ; promo choisie par l'étudiant, sinon
// promo / campus / année officiels (inscriptions), sinon déduits du planning ou des notes
export function useStudentInfo() {
    const username = useSettingsStore((state) => state.settings.username);
    const settingsCampus = useSettingsStore((state) => state.settings.campus);
    const planning = usePlanningStore((state) => state.planning);
    const notes = useNotesStore((state) => state.notes);
    const scrapedPromo = useProfileStore((state) => state.promo);
    const scrapedCampus = useProfileStore((state) => state.campus);
    const scrapedSchoolYear = useProfileStore((state) => state.schoolYear);
    const { chosen } = usePromoChoice();
    const profile = useMemo(
        () => getStudentProfile(planning, notes),
        [planning, notes]
    );
    // Choix de l'étudiant parmi ses promotions : il l'emporte toujours
    if (chosen) {
        return {
            username,
            promo: chosen.promo,
            promoSource: "choix" as PromoSource,
            campus: chosen.campus ?? scrapedCampus ?? settingsCampus,
            schoolYear: chosen.schoolYear ?? scrapedSchoolYear
        };
    }
    // Promo enregistrée une année scolaire passée (ex. FISA4 en 2025-2026) :
    // ignorée en attendant la relecture des inscriptions
    const scrapedIsCurrent =
        !scrapedSchoolYear || scrapedSchoolYear === currentSchoolYear();
    const fromRegistrations = !!(scrapedIsCurrent && scrapedPromo);
    // D'où vient la promo affichée (joint aux signalements de bug)
    const promoSource: PromoSource = fromRegistrations
        ? "inscriptions"
        : profile
          ? profile.source
          : null;
    return {
        username,
        promo: fromRegistrations ? scrapedPromo : profile?.promo,
        promoSource,
        campus: scrapedCampus ?? profile?.campus ?? settingsCampus,
        schoolYear:
            (scrapedIsCurrent && scrapedSchoolYear) || profile?.schoolYear
    };
}
