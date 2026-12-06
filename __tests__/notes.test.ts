import { getNotesFromResponse } from "@/webAurion/utils/NoteUtils";
import {
    filterNotesBySemesterNumber,
    getCurrentSemester,
    getLatestNoteSemester,
    getStudentYear,
    isApprentice,
    getDefaultSemester,
    getNoteSemester,
    getNoteSemesters,
    semesterYear
} from "@/utils/notes";
import { newNotesNotification } from "@/utils/notificationConfig";
import { noteId, useNotesStore } from "@/stores/webaurionStore";
import type { NotesList } from "@/webAurion/utils/types";

jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn(async () => null),
    saveStateToStorage: jest.fn(),
    clearStateFromStorage: jest.fn()
}));
jest.mock("@/utils/widgetSync", () => ({
    syncNotesToSiri: jest.fn(),
    clearNotesForSiri: jest.fn(),
    syncPlanningToWidgets: jest.fn(),
    clearPlanningWidgets: jest.fn()
}));
jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// En-tête réel de la page « Mes notes » (LearnerNotationListPage.xhtml, mode « reflow »)
const TITLES = [
    "Date",
    "Code",
    "Libellé",
    "Note",
    "Motif d'absence",
    "Appréciation",
    "Intervenants"
];
const page = (body: string) =>
    `<form id="form" action="/webAurion/faces/LearnerNotationListPage.xhtml"><div id="form:dataTableFavori" class="ui-datatable ui-datatable-reflow"><div class="ui-datatable-tablewrapper"><table role="grid"><thead><tr>${TITLES.map(
        (title) =>
            `<th class="ui-state-default"><span class="ui-column-resizer">&nbsp;</span><span class="ui-column-title">${title}</span><input class="ui-column-filter" style="display: none"></th>`
    ).join(
        ""
    )}</tr></thead><tbody id="form:dataTableFavori_data">${body}</tbody></table></div></div></form>`;
const row = (values: string[]) =>
    `<tr data-ri="0" class="ui-widget-content">${values
        .map(
            (value, index) =>
                `<td role="gridcell"><span class="ui-column-title">${TITLES[index]}</span>${value}</td>`
        )
        .join("")}</tr>`;

describe("lecture de « Mes notes »", () => {
    it("ne renvoie rien pour « Aucun enregistrement » (page réelle)", () => {
        expect(
            getNotesFromResponse(
                page(
                    '<tr class="ui-widget-content ui-datatable-empty-message"><td colspan="7">Aucun enregistrement</td></tr>'
                )
            )
        ).toEqual([]);
    });

    it("lit chaque colonne sans le titre répété du mode « reflow »", () => {
        const notes = getNotesFromResponse(
            page(
                row([
                    "12/03/2027",
                    "24_CIR3N_A3_S1_ALGO_C_DS1",
                    "Algorithmique DS 1 - S1",
                    "15.5",
                    "",
                    "Bien",
                    "MARTIN Paul"
                ]) +
                    row([
                        "14/03/2027",
                        "24_CIR3N_A3_S1_ALGO_C_DS2",
                        "Algorithmique DS 2 - S1",
                        "12",
                        "",
                        "",
                        "MARTIN Paul"
                    ])
            )
        );
        expect(notes).toHaveLength(2);
        expect(notes[0].notes[0]).toEqual({
            date: "12/03/2027",
            code: "24_CIR3N_A3_S1_ALGO_C_DS1",
            subject: "Algorithmique DS 1 - S1",
            note: "15.5",
            absence: "",
            description: "Bien",
            instructor: "MARTIN Paul"
        });
    });
});

describe("semestres du cursus (S1 à S10)", () => {
    it("situe chaque note dans le cursus", () => {
        expect(getNoteSemester("24_CIR1N_A1_S1_ALGO_C_DS1")).toBe(1);
        expect(getNoteSemester("24_CIR1N_A1_S2_ALGO_C_DS1")).toBe(2);
        // Semestre 1 de l'année 3 : S5
        expect(getNoteSemester("24_CIR3N_A3_S1_ALGO_C_DS1")).toBe(5);
        expect(getNoteSemester("24_M2_A5_S2_PROJET")).toBe(10);
        // Semestre déjà absolu
        expect(getNoteSemester("24_CIR3N_S6_RESEAU_DS")).toBe(6);
        expect(getNoteSemester("24_SANS_SEMESTRE")).toBeNull();
        expect(semesterYear(5)).toBe(3);
        expect(semesterYear(10)).toBe(5);
    });

    const list = (code: string): NotesList => ({ code, notes: [] });
    const notes = [
        list("24_A3_S1_ALGO_DS1"),
        list("24_A3_S2_RESEAU_DS1"),
        list("23_A2_S1_MATHS_DS1")
    ];

    it("liste les semestres qui ont des notes et filtre par semestre", () => {
        expect(getNoteSemesters(notes)).toEqual([3, 5, 6]);
        expect(filterNotesBySemesterNumber(notes, 5)).toEqual([notes[0]]);
    });

    it("ouvre le semestre en cours : impair à l'automne, pair au printemps", () => {
        expect(getDefaultSemester([3, 5, 6], new Date(2026, 10, 15))).toBe(5);
        expect(getDefaultSemester([3, 5, 6], new Date(2027, 2, 15))).toBe(6);
        expect(getDefaultSemester([3], new Date(2027, 2, 15))).toBe(3);
        expect(getDefaultSemester([], new Date())).toBeNull();
    });
});

describe("nouvelles notes", () => {
    const note = (code: string, date: string, subject: string) => ({
        date,
        code,
        subject,
        note: "14",
        absence: "",
        description: "",
        instructor: ""
    });
    const ds1 = note(
        "24_A3_S1_ALGO_DS1",
        "12/03/2027",
        "Algorithmique DS 1 - S1"
    );
    const ds2 = note(
        "24_A3_S1_ALGO_DS2",
        "14/03/2027",
        "Algorithmique DS 2 - S1"
    );
    const reseau = note("24_A3_S1_RES_DS1", "15/03/2027", "Réseaux DS 1");

    beforeEach(() => useNotesStore.getState().clearNotes());

    it("ne notifie rien à la première lecture, puis seulement les notes apparues", () => {
        const store = useNotesStore.getState();
        expect(store.applyNotes([{ code: ds1.code, notes: [ds1] }])).toEqual(
            []
        );
        expect(
            useNotesStore.getState().applyNotes([
                { code: ds1.code, notes: [ds1] },
                { code: ds2.code, notes: [ds2] }
            ])
        ).toEqual([ds2]);
        expect(useNotesStore.getState().knownNoteIds).toEqual([
            noteId(ds1),
            noteId(ds2)
        ]);
    });

    it("annonce la matière sans la note", () => {
        expect(newNotesNotification([ds2])).toEqual({
            title: "Nouvelle note",
            body: "Algorithmique. Touchez pour la voir."
        });
        expect(newNotesNotification([ds1, ds2, reseau])).toEqual({
            title: "3 nouvelles notes",
            body: "Algorithmique, Réseaux. Touchez pour les voir."
        });
    });
});

describe("alternance (FISA)", () => {
    const note = (code: string, date: string): NotesList => ({
        code,
        notes: [
            {
                date,
                code,
                subject: "",
                note: "12",
                absence: "",
                description: "",
                instructor: ""
            }
        ]
    });
    const notes = [
        note("24_FISA3N_A3_S1_RESEAU_DS1", "20/10/2026"),
        note("24_FISA3N_A3_S2_PROJET_DS1", "05/12/2026")
    ];

    it("reconnaît un étudiant en alternance", () => {
        expect(isApprentice("FISA3")).toBe(true);
        expect(isApprentice("CIPA4")).toBe(true);
        expect(isApprentice("CIR3")).toBe(false);
        expect(isApprentice(undefined, notes)).toBe(true);
        expect(
            isApprentice(undefined, [note("24_CIR3N_A3_S1_X", "01/10/2026")])
        ).toBe(false);
    });

    it("ouvre le semestre de la note la plus récente, pas celui du calendrier", () => {
        const december = new Date(2026, 11, 6); // calendrier : semestre impair
        expect(getLatestNoteSemester(notes)).toBe(6);
        expect(
            getCurrentSemester(notes, { apprentice: true, date: december })
        ).toBe(6);
        expect(
            getCurrentSemester(notes, { apprentice: false, date: december })
        ).toBe(5);
    });
});

describe("année actuelle de l'étudiant", () => {
    const note = (code: string, date: string): NotesList => ({
        code,
        notes: [
            {
                date,
                code,
                subject: "",
                note: "12",
                absence: "",
                description: "",
                instructor: ""
            }
        ]
    });
    // FISA qui a fait ses deux premières années à l'école, aujourd'hui en 3e année
    const notes = [
        note("23_CIR1N_A1_S2_MATHS_DS1", "10/05/2025"),
        note("24_CIR2N_A2_S4_ALGO_DS1", "12/05/2026"),
        note("25_FISA3N_A3_S5_RESEAU_DS1", "20/10/2026")
    ];

    it("lit l'année dans la promo, quelle que soit la filière", () => {
        expect(getStudentYear("CIR1")).toBe(1);
        expect(getStudentYear("FISA3")).toBe(3);
        expect(getStudentYear("CIPA5")).toBe(5);
        expect(getStudentYear("M1")).toBe(4);
        expect(getStudentYear("M2")).toBe(5);
        expect(getStudentYear(undefined)).toBeNull();
    });

    it("garde S1 à S4 dans la liste mais ouvre l'année en cours", () => {
        expect(getNoteSemesters(notes)).toEqual([2, 4, 5]);
        expect(
            getCurrentSemester(notes, {
                apprentice: true,
                year: 3,
                date: new Date(2027, 2, 1)
            })
        ).toBe(5);
    });

    it("reste sur l'année en cours même sans note encore", () => {
        // Passé en 4e année, aucune note de S7 ou S8 pour l'instant
        expect(
            getCurrentSemester(notes, {
                apprentice: true,
                year: 4,
                date: new Date(2027, 9, 1)
            })
        ).toBe(7);
        expect(
            getCurrentSemester(notes, {
                apprentice: false,
                year: 4,
                date: new Date(2028, 2, 1)
            })
        ).toBe(8);
    });
});
