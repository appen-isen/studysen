import { load } from "cheerio";
import { Note, NotesList } from "./types";

type NoteField = Exclude<keyof Note, number>;

// Colonne du tableau « Mes notes », reconnue à son titre (français ou anglais)
function noteColumn(title: string): NoteField | null {
    if (/^date/i.test(title)) return "date";
    if (/^code/i.test(title)) return "code";
    if (/libell[ée]|label|subject|title/i.test(title)) return "subject";
    if (/motif|absence/i.test(title)) return "absence";
    if (/^note|grade|mark/i.test(title)) return "note";
    if (/appr[ée]ciation|comment|assessment/i.test(title)) return "description";
    if (/intervenant|instructor|teacher|lecturer/i.test(title))
        return "instructor";
    return null;
}

// Ordre des colonnes de la page quand les titres ne sont pas lisibles
const DEFAULT_COLUMNS: NoteField[] = [
    "date",
    "code",
    "subject",
    "note",
    "absence",
    "description",
    "instructor"
];

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function getNotesFromResponse(htmlReponse: string): NotesList[] {
    const parser = load(htmlReponse);
    // Tableau des notes (« dataTableFavori »), sinon le premier tableau à en-têtes
    const table = parser('[id="form:dataTableFavori"] table').first().length
        ? parser('[id="form:dataTableFavori"] table').first()
        : parser("table")
              .filter((_, el) => parser(el).find("thead th").length > 0)
              .first();

    // Position de chaque colonne d'après son titre
    const titles = table
        .find("thead th")
        .toArray()
        .map((th) =>
            noteColumn(
                clean(
                    parser(th).find(".ui-column-title").text() ||
                        parser(th).text()
                )
            )
        );
    const columns =
        titles.includes("code") && titles.includes("note")
            ? titles
            : DEFAULT_COLUMNS;

    const rows = table.find("tbody tr");
    const notes: Note[] = [];
    rows.each((_, row) => {
        const cells = parser(row).children("td");
        // Ligne « Aucun enregistrement » : une seule cellule
        if (cells.length < 2) return;
        const note: Note = {
            date: "",
            code: "",
            subject: "",
            note: "",
            absence: "",
            description: "",
            instructor: ""
        };
        cells.each((index, cell) => {
            const field = columns[index];
            if (!field) return;
            // Tableau en mode « reflow » : le titre est répété dans la cellule
            note[field] = clean(
                parser(cell)
                    .clone()
                    .find(".ui-column-title")
                    .remove()
                    .end()
                    .text()
            );
        });
        // Ignorer les notes vides
        if (note.code !== "") notes.push(note);
    });

    // On regroupe les notes par code de matière
    const notesByCode: NotesList[] = [];
    notes.forEach((note) => {
        const existingNote = notesByCode.find((n) => n.code === note.code);
        if (existingNote) existingNote.notes.push(note);
        else notesByCode.push({ code: note.code, notes: [note] });
    });
    return notesByCode;
}
