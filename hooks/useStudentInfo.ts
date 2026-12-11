import { getSecureStoreItem } from "@/stores/secureStore";
import useProfileStore from "@/stores/profileStore";
import useSettingsStore from "@/stores/settingsStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import { currentSchoolYear, getStudentProfile } from "@/utils/studentProfile";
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

// Identité de l'étudiant : nom WebAurion, promo / campus / année officiels
// (inscriptions scrapées) sinon déduits du planning ou des notes
export function useStudentInfo() {
    const username = useSettingsStore((state) => state.settings.username);
    const settingsCampus = useSettingsStore((state) => state.settings.campus);
    const planning = usePlanningStore((state) => state.planning);
    const notes = useNotesStore((state) => state.notes);
    const scrapedPromo = useProfileStore((state) => state.promo);
    const scrapedCampus = useProfileStore((state) => state.campus);
    const scrapedSchoolYear = useProfileStore((state) => state.schoolYear);
    const profile = useMemo(
        () => getStudentProfile(planning, notes),
        [planning, notes]
    );
    // Promo enregistrée une année scolaire passée (ex. FISA4 en 2025-2026) :
    // ignorée en attendant la relecture des inscriptions
    const scrapedIsCurrent =
        !scrapedSchoolYear || scrapedSchoolYear === currentSchoolYear();
    return {
        username,
        promo: (scrapedIsCurrent && scrapedPromo) || profile?.promo,
        campus: scrapedCampus ?? profile?.campus ?? settingsCampus,
        schoolYear:
            (scrapedIsCurrent && scrapedSchoolYear) || profile?.schoolYear
    };
}
