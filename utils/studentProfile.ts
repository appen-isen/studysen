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

// Année scolaire à retenir parmi celles trouvées : l'année en cours d'abord.
// Une ligne de l'année prochaine (pré-inscription « A3N 2027-2028 ») ne doit
// pas l'emporter sur la promo actuelle (« A2N 2026-2027 »). Sans l'année en
// cours : la plus récente qui n'est pas dans le futur, sinon la plus récente.
// "2025-2026" < "2026-2027" : l'ordre alphabétique suit l'ordre chronologique
function preferredSchoolYear(
    years: (string | undefined)[],
    current = currentSchoolYear()
) {
    const known = [...new Set(years.filter((y): y is string => !!y))].sort();
    if (known.includes(current)) return current;
    return known.filter((y) => y <= current).at(-1) ?? known.at(-1);
}

// Groupe le plus fréquent du planning, sur l'année scolaire en cours :
// un cours partagé entre promos ("CEST1 Nantes / CIR1 Nantes") ne l'emporte
// pas sur la promo de l'étudiant, et des cours de l'an dernier restés en cache
// ("FISA4N 2025-2026") ne l'emportent pas sur la promo actuelle
export function profileFromPlanning(
    events: PlanningEvent[]
): StudentProfile | null {
    const counts = planningGroupCounts(events);
    const year = preferredSchoolYear(counts.map((e) => e.profile.schoolYear));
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

// Origine de la promo affichée : choix de l'étudiant, inscriptions WebAurion,
// planning ou notes
export type PromoSource =
    "choix" | "inscriptions" | "planning" | "notes" | null;

export function getStudentProfile(
    planning: PlanningEvent[],
    notes: NotesList[]
): (StudentProfile & { source: "planning" | "notes" }) | null {
    const fromPlanning = profileFromPlanning(planning);
    if (fromPlanning) return { ...fromPlanning, source: "planning" };
    const fromNotes = profileFromNotes(notes);
    return fromNotes ? { ...fromNotes, source: "notes" } : null;
}

// Promotions de l'année en cours lues sur « Mes inscriptions » : une ligne de
// type PROMOTION par promo ("FISA3N 2026-2027" → FISA3). La promo vient de la
// colonne Groupe, qui donne aussi campus et année ; le code ("CIPA3_NANTES")
// ne sert que de repli et aide à la reconnaître dans le planning et les notes.
function registrationCandidates(registrations: AurionRegistration[]) {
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
    // Année en cours ; une ligne d'une autre année (passée ou à venir) est écartée
    const year = preferredSchoolYear(parsed.map((c) => c.profile.schoolYear));
    const kept = parsed.filter(
        (c) => !year || !c.profile.schoolYear || c.profile.schoolYear === year
    );
    // Une seule entrée par promo et campus (doublons possibles sur la page)
    const seen = new Set<string>();
    return kept.filter((c) => {
        const key = `${c.profile.promo}|${c.profile.campus ?? ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

// Promos proposées à l'étudiant quand il est inscrit dans plusieurs
// promotions cette année (ex. A3 et FISA3) : c'est lui qui choisit
export function promotionChoices(
    registrations: AurionRegistration[]
): StudentProfile[] {
    return registrationCandidates(registrations).map((c) => c.profile);
}

// Promo par défaut quand l'étudiant n'a pas (encore) choisi. Plusieurs
// promotions : celle qui revient le plus souvent dans son planning, puis
// celle de ses notes, sinon la première du tableau.
export function profileFromRegistrations(
    registrations: AurionRegistration[],
    planning: PlanningEvent[] = [],
    notes: NotesList[] = []
): StudentProfile | null {
    const candidates = registrationCandidates(registrations);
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
