import { CAMPUS } from "@/stores/settingsStore";
import {
    AurionRegistration,
    isPromotionRegistration
} from "@/webAurion/utils/AurionUtils";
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
    return CAMPUS.find(
        (campus) => campus.toLowerCase() === value.toLowerCase()
    );
}

// Occurrences de chaque groupe "promo + campus + année" dans le planning
function planningGroupCounts(events: PlanningEvent[]) {
    const counts = new Map<
        string,
        { profile: StudentProfile; count: number }
    >();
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
    return [...counts.values()];
}

// "2025-2026" < "2026-2027" : l'ordre alphabétique suit l'ordre chronologique
function latestSchoolYear(years: (string | undefined)[]) {
    return years.filter(Boolean).sort().at(-1);
}

// Groupe le plus fréquent du planning, sur l'année scolaire la plus récente :
// un cours partagé entre promos ("CEST1 Nantes / CIR1 Nantes") ne l'emporte
// pas sur la promo de l'étudiant, et des cours de l'an dernier restés en cache
// ("FISA4N 2025-2026") ne l'emportent pas sur la promo actuelle
export function profileFromPlanning(
    events: PlanningEvent[]
): StudentProfile | null {
    const counts = planningGroupCounts(events);
    const year = latestSchoolYear(counts.map((e) => e.profile.schoolYear));
    let best: { profile: StudentProfile; count: number } | null = null;
    for (const entry of counts) {
        if (entry.profile.schoolYear !== year) continue;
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

// Source officielle : les inscriptions de type PROMOTION de l'année en cours.
// La promo est celle de la colonne Groupe ("FISA3N 2026-2027" → FISA3), qui
// donne aussi le campus et l'année ; le code ("CIPA3_NANTES") ne sert que de
// repli. Étudiant inscrit dans plusieurs promotions (ex. A3 + FISA3) : on garde
// celle qui revient le plus souvent dans son planning, puis celle de ses notes.
export function profileFromRegistrations(
    registrations: AurionRegistration[],
    planning: PlanningEvent[] = [],
    notes: NotesList[] = []
): StudentProfile | null {
    // Seuls les groupes de type PROMOTION donnent la promo (pas les TD, options...)
    const parsed = registrations
        .filter(isPromotionRegistration)
        .map(({ group, code }) => {
            const codeMatch = code?.match(/^([A-Za-z]+\d*)_([A-Za-z]+)/);
            const groupMatch = group.match(
                /^([A-Za-z]+\d+)([A-Z])\s+(\d{4}-\d{4})/
            );
            const schoolYear =
                groupMatch?.[3] ?? group.match(/\d{4}-\d{4}/)?.[0];
            const groupPromo = groupMatch?.[1].toUpperCase();
            const codePromo = codeMatch?.[1].toUpperCase();
            const promo = groupPromo ?? codePromo ?? "";
            const campus =
                (groupMatch && CAMPUS_BY_LETTER[groupMatch[2]]) ??
                (codeMatch && normalizeCampus(codeMatch[2]));
            if (!promo) return null;
            const profile: StudentProfile = { promo };
            if (campus) profile.campus = campus;
            if (schoolYear) profile.schoolYear = schoolYear;
            // Noms possibles de cette promo dans le planning ou les notes
            const names = [groupPromo, codePromo].filter(
                (name): name is string => !!name
            );
            return { profile, names };
        })
        .filter(
            (candidate): candidate is NonNullable<typeof candidate> =>
                candidate !== null
        );
    // Page de l'année en cours ; par sécurité, on écarte une année plus ancienne
    const year = latestSchoolYear(parsed.map((c) => c.profile.schoolYear));
    const candidates = parsed.filter(
        (c) => !year || !c.profile.schoolYear || c.profile.schoolYear === year
    );
    if (candidates.length <= 1) return candidates[0]?.profile ?? null;

    // Départage par le planning : nombre de cours de chaque promotion
    const counts = planningGroupCounts(planning);
    const score = ({ profile, names }: (typeof candidates)[number]) =>
        counts
            .filter(
                ({ profile: group }) =>
                    names.includes(group.promo) &&
                    (!profile.campus || group.campus === profile.campus) &&
                    (!profile.schoolYear ||
                        group.schoolYear === profile.schoolYear)
            )
            .reduce((total, { count }) => total + count, 0);
    let best: { candidate: (typeof candidates)[number]; score: number } | null =
        null;
    for (const candidate of candidates) {
        const value = score(candidate);
        if (value > 0 && (!best || value > best.score)) {
            best = { candidate, score: value };
        }
    }
    if (best) return best.candidate.profile;

    // Planning vide ou sans ces groupes : promo des codes de notes
    const fromNotes = profileFromNotes(notes);
    const byNotes =
        fromNotes && candidates.find((c) => c.names.includes(fromNotes.promo));
    return byNotes?.profile ?? candidates[0].profile;
}

// Année scolaire en cours ("2026-2027"), qui commence en août
export function currentSchoolYear(date = new Date()): string {
    const start =
        date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
    return `${start}-${start + 1}`;
}
