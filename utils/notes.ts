import { Note, NotesList } from "@/webAurion/utils/types";
import { getSemester, parseDate } from "./date";

// Fonction pour grouper les notes par matières
export function groupNotesBySubject(notes: NotesList[]): NotesList[] {
    const notesByCode: NotesList[] = [];
    notes.forEach((note: NotesList) => {
        // On regroupe par code de matière
        let code = note.code;

        // On retire les informations de DS pour regrouper les notes
        code = code.replace(/_DSS/, "");
        code = code.replace(/_DS\d?/, "");
        code = code.replace(/_EPC\d?/, "");
        code = code.replace(/_CC/, "");
        code = code.replace(/_TP/, "");

        const existingNote = notesByCode.find((n) => n.code === code);
        if (existingNote) {
            existingNote.notes = [...existingNote.notes, ...note.notes];
        } else {
            notesByCode.push({
                code,
                notes: [...note.notes]
            });
        }
    });
    // On trie les notes par date
    notesByCode.forEach((note) => {
        note.notes.sort((a, b) => {
            const [dayA, monthA, yearA] = a.date.split("/").map(Number);
            const [dayB, monthB, yearB] = b.date.split("/").map(Number);
            const dateA = new Date(yearA, monthA - 1, dayA);
            const dateB = new Date(yearB, monthB - 1, dayB);
            return dateA.getTime() - dateB.getTime();
        });
    });
    return notesByCode;
}

// Fonction pour calculer la moyenne des notes
export function calculateAverage(notes: NotesList[]): string {
    let total = 0;
    let count = 0;
    notes.forEach((noteList) => {
        noteList.notes.forEach((note) => {
            let noteValue = parseFloat(note.note);
            //On vérifie si la note est un nombre valide
            if (!isNaN(noteValue)) {
                total += parseFloat(note.note);
                count++;
            }
        });
    });

    if (count === 0) return "--,--";

    return (total / count).toFixed(2).replace(".", ",");
}

// Fonction pour obtenir le nom de la matière à partir d'un groupe de note
export function getSubjectNameFromGroup(notes: Note[]): string {
    // On recherche le titre le plus pertinent (souvent le titre du DS)
    let subject = notes[0].subject;
    notes.forEach((note) => {
        if (/_DS\d?$/.test(note.subject)) {
            subject = note.subject;
        }
    });
    subject = getSubjectName(subject);
    subject = subject.replaceAll(/Contrôle continu/g, "");
    subject = subject.replaceAll(/Synthèse/g, "");
    //Pour les fautes d'orthographe à cause des profs...
    subject = subject.replaceAll(/Contôle continu/g, "");

    return subject.trim();
}

export function getSubjectName(subject: string) {
    // On retire l'indication du semestre
    subject = subject.replaceAll(/S\d$/g, "");
    subject = subject.replaceAll(/- S\d$/g, "");
    subject = subject.replaceAll(/ - Semestre \d$/g, "");

    // On retire l'indication du DS
    subject = subject.replaceAll(/DS \d?/g, "");
    subject = subject.replaceAll(/DS\d?/g, "");
    // Séparateurs restés seuls en fin de libellé (« Algorithmique  - »)
    return subject
        .replace(/\s+/g, " ")
        .replace(/[\s\-–:]+$/, "")
        .trim();
}

// Fonction pour récupérer le numéro du DS à partir du code de la note
export function getDSNumber(code: string): string {
    if (code.endsWith("_CC")) return "CC";
    if (code.endsWith("_TP")) return "TP";
    if (code.endsWith("_DSS")) return "Syn";
    if (code.endsWith("_DEC_JUR")) return "JURY";
    let matchDS = code.match(/_DS(\d)/);
    if (matchDS) {
        return "DS" + matchDS[1];
    }
    let matchEPC = code.match(/_EPC(\d)/);
    if (matchEPC) {
        return "EPC" + matchEPC[1];
    }

    return "DS";
}

// Fonction pour récupérer le semestre à partir du code de la note
export function getSemesterFromCode(code: string): number {
    const match = code.match(/_S(\d+)/);
    return match ? parseInt(match[1]) : 1;
}

// ─── Semestres du cursus (5 ans = 10 semestres, S1 à S10) ────────────────
// Année 1 : S1 et S2, année 2 : S3 et S4... année 5 : S9 et S10.

export const SEMESTER_COUNT = 10;

// Semestre du cursus (1 à 10) d'après le code WebAurion de la note, null si absent.
// « A3_S1 » (semestre 1 de l'année 3) donne S5 ; « S6 » seul reste S6.
export function getNoteSemester(code: string): number | null {
    const semester = code.match(/_S(\d+)(?:_|$)/)?.[1];
    if (!semester) return null;
    const number = parseInt(semester, 10);
    const year = code.match(/_A(\d)(?:_|$)/)?.[1];
    const absolute =
        year && number <= 2 ? (parseInt(year, 10) - 1) * 2 + number : number;
    return absolute >= 1 && absolute <= SEMESTER_COUNT ? absolute : null;
}

// Année du cursus (1 à 5) d'un semestre
export function semesterYear(semester: number): number {
    return Math.ceil(semester / 2);
}

// Semestres qui ont au moins une note, dans l'ordre
export function getNoteSemesters(notes: NotesList[]): number[] {
    const found = new Set<number>();
    for (const list of notes) {
        const semester = getNoteSemester(list.code);
        if (semester) found.add(semester);
    }
    return [...found].sort((a, b) => a - b);
}

// Semestre affiché à l'ouverture : le plus récent qui correspond à la période
// en cours (impair de septembre à janvier, pair ensuite), sinon le plus récent
export function getDefaultSemester(
    semesters: number[],
    date: Date = new Date()
): number | null {
    if (semesters.length === 0) return null;
    const period = getSemester(date); // 0 : impair, 1 : pair
    const matching = semesters.filter((s) => (s - 1) % 2 === period);
    return (matching.length ? matching : semesters).at(-1)!;
}

// Étudiant en alternance (FISA) : groupe « FISA3 », code d'inscription « CIPA3 »,
// ou codes de notes de ces promotions (« 24_FISA3N_... »)
export function isApprentice(
    promo: string | null | undefined,
    notes: NotesList[] = []
): boolean {
    if (promo && /^(FISA|CIPA)/i.test(promo)) return true;
    return notes.some((list) => /^\d{2}_(FISA|CIPA)\d/i.test(list.code));
}

// Semestre de la note la plus récente (null sans note datée et classée)
export function getLatestNoteSemester(notes: NotesList[]): number | null {
    let latest: { time: number; semester: number } | null = null;
    for (const list of notes) {
        const semester = getNoteSemester(list.code);
        if (!semester) continue;
        for (const note of list.notes) {
            const time = parseDate(note.date).getTime();
            if (Number.isNaN(time)) continue;
            if (!latest || time > latest.time) latest = { time, semester };
        }
    }
    return latest?.semester ?? null;
}

// Année actuelle de l'étudiant (1 à 5) d'après sa promo, quelle que soit la
// filière : « CIR1 » → 1, « FISA3 » / « CIPA3 » → 3, « M1 » → 4, « M2 » → 5
export function getStudentYear(
    promo: string | null | undefined
): number | null {
    if (!promo) return null;
    const master = promo.match(/^M([12])$/i)?.[1];
    if (master) return 3 + parseInt(master, 10);
    const year = promo.match(/(\d)$/)?.[1];
    const number = year ? parseInt(year, 10) : NaN;
    return number >= 1 && number <= 5 ? number : null;
}

// Semestre ouvert par défaut, toujours dans l'année actuelle de l'étudiant
// quand elle est connue (même sans note encore : la page reste sur l'année en cours).
// En alternance (FISA), les semestres ne suivent pas le calendrier
// septembre-janvier / février-juillet : on part de la note la plus récente.
// Sinon, semestre de la période en cours (impair à l'automne, pair ensuite).
export function getCurrentSemester(
    notes: NotesList[],
    {
        apprentice,
        year,
        date = new Date()
    }: { apprentice: boolean; year?: number | null; date?: Date }
): number | null {
    const latest = apprentice ? getLatestNoteSemester(notes) : null;
    if (year) {
        if (latest && semesterYear(latest) === year) return latest;
        return year * 2 - 1 + getSemester(date);
    }
    return latest ?? getDefaultSemester(getNoteSemesters(notes), date);
}

// Notes d'un semestre du cursus (S1 à S10)
export function filterNotesBySemesterNumber(
    notes: NotesList[],
    semester: number
): NotesList[] {
    return notes.filter((list) => getNoteSemester(list.code) === semester);
}

//Fonction permettant de retourner les X dernières notes par date
export function getLatestNotes(
    notes: NotesList[],
    numberOfNotes: number
): Note[] {
    const allNotes: Note[] = notes.flatMap((n) => n.notes);

    // Trier les notes par date décroissante en utilisant la fonction parseDate
    allNotes.sort(
        (a, b) => parseDate(b.date).getTime() - parseDate(a.date).getTime()
    );

    // Récupérer les X dernières notes
    return allNotes.slice(0, numberOfNotes);
}
