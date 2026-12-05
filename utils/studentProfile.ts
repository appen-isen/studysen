import { CAMPUS } from "@/stores/settingsStore";
import { AurionRegistration } from "@/webAurion/utils/AurionUtils";
import { NotesList, PlanningEvent } from "@/webAurion/utils/types";

export type Campus = (typeof CAMPUS)[number];

// Promo, campus et année scolaire de l'étudiant, déduits des données WebAurion
export type StudentProfile = {
    promo: string;
    campus?: Campus;
    // Ex. : "2024-2025" (absent quand seul le code de note est disponible)
    schoolYear?: string;
};

// Groupe d'un cours : "CIR1 Nantes 2024-2025" (plusieurs séparés par " / ")
// ou sans nom de campus : "FISA3N 2026-2027" (la lettre finale est le campus)
const GROUP_PATTERN = new RegExp(
    `\\b([A-Z][A-Z]*\\d+)\\s+(${CAMPUS.join("|")})\\s+(\\d{4}-\\d{4})\\b` +
        `|\\b([A-Z][A-Z]*\\d+)([NBCRP])\\s+(\\d{4}-\\d{4})\\b`,
    "gi"
);

// Code de note : "24_CIR1N_A1_S1_ALGO_C_DS1" → promo CIR1, campus N(antes)
const NOTE_CODE_PATTERN = /^\d{2}_([A-Z]+\d+)([NBCRP])_/i;
const CAMPUS_BY_LETTER: Record<string, Campus> = {
    N: "Nantes",
    B: "Brest",
    C: "Caen",
    R: "Rennes",
    P: "Paris"
};

function normalizeCampus(value: string): Campus | undefined {
    return CAMPUS.find((campus) => campus.toLowerCase() === value.toLowerCase());
}

// Groupe le plus fréquent du planning : un cours partagé entre promos
// ("CEST1 Nantes / CIR1 Nantes") ne l'emporte pas sur la promo de l'étudiant
export function profileFromPlanning(
    events: PlanningEvent[]
): StudentProfile | null {
    const counts = new Map<string, { profile: StudentProfile; count: number }>();
    for (const event of events) {
        for (const match of event.learners?.matchAll(GROUP_PATTERN) ?? []) {
            const campus = match[2]
                ? normalizeCampus(match[2])
                : match[5]
                  ? CAMPUS_BY_LETTER[match[5]]
                  : undefined;
            if (!campus) continue;
            const profile = {
                promo: (match[1] ?? match[4]).toUpperCase(),
                campus,
                schoolYear: match[3] ?? match[6]
            };
            const key = `${profile.promo}|${campus}|${profile.schoolYear}`;
            const entry = counts.get(key);
            if (entry) entry.count += 1;
            else counts.set(key, { profile, count: 1 });
        }
    }
    let best: { profile: StudentProfile; count: number } | null = null;
    for (const entry of counts.values()) {
        if (!best || entry.count > best.count) best = entry;
    }
    return best?.profile ?? null;
}

// Repli : premier code de note reconnu
export function profileFromNotes(notes: NotesList[]): StudentProfile | null {
    for (const list of notes) {
        const match = list.code.match(NOTE_CODE_PATTERN);
        const campus = match && CAMPUS_BY_LETTER[match[2].toUpperCase()];
        if (match && campus) {
            return { promo: match[1].toUpperCase(), campus };
        }
    }
    return null;
}

export function getStudentProfile(
    planning: PlanningEvent[],
    notes: NotesList[]
): StudentProfile | null {
    return profileFromPlanning(planning) ?? profileFromNotes(notes);
}

// Source officielle : les inscriptions PROMOTION de l'année en cours.
// Le code ("CIPA3_NANTES") est le plus fiable ; le groupe ("FISA3N 2026-2027")
// donne l'année scolaire et sert de repli pour promo / campus.
// `hint` (promo déduite du planning ou des notes) départage les étudiants
// inscrits dans plusieurs promotions (ex. scolaire + apprentissage).
export function profileFromRegistrations(
    registrations: AurionRegistration[],
    hint?: StudentProfile | null
): StudentProfile | null {
    const candidates = registrations
        .map(({ group, code }) => {
            const codeMatch = code?.match(/^([A-Za-z]+\d*)_([A-Za-z]+)/);
            const groupMatch = group.match(
                /^([A-Za-z]+\d+)([A-Z])\s+(\d{4}-\d{4})/
            );
            const schoolYear =
                groupMatch?.[3] ?? group.match(/\d{4}-\d{4}/)?.[0];
            const groupPromo = groupMatch?.[1].toUpperCase();
            const codePromo = codeMatch?.[1].toUpperCase();
            const promo = codePromo ?? groupPromo ?? "";
            const campus =
                (codeMatch && normalizeCampus(codeMatch[2])) ??
                (groupMatch && CAMPUS_BY_LETTER[groupMatch[2]]);
            if (!promo) return null;
            const profile: StudentProfile = { promo };
            if (campus) profile.campus = campus;
            if (schoolYear) profile.schoolYear = schoolYear;
            // Jetons de comparaison pour le départage : le hint (planning ou
            // notes) peut refléter le groupe ("FISA3") ou le code ("CIPA3")
            return { profile, groupPromo, codePromo };
        })
        .filter(
            (candidate): candidate is NonNullable<typeof candidate> =>
                candidate !== null
        );
    const preferred = candidates.find(
        (candidate) =>
            hint?.promo &&
            [candidate.groupPromo, candidate.codePromo].includes(
                hint.promo.toUpperCase()
            )
    );
    return preferred?.profile ?? candidates[0]?.profile ?? null;
}
