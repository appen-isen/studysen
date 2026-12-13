jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import {
    getPromotionRegistrations,
    getRegistrations
} from "@/webAurion/utils/AurionUtils";
import {
    currentSchoolYear,
    profileFromPlanning,
    profileFromRegistrations
} from "@/utils/studentProfile";
import { NotesList, PlanningEvent } from "@/webAurion/utils/types";

// Extrait réel du tableau "My current year registrations" (WebAurion PrimeFaces)
const REGISTRATIONS_HTML = `
<div id="form:j_idt181" class="ui-datatable">
  <table role="grid">
    <tbody id="form:j_idt181_data">
      <tr data-ri="0" class="ui-widget-content ui-datatable-even CursorInitial" role="row">
        <td role="gridcell" class="TexAlLeft"><span class="ui-column-title">Groupe</span><span class="preformatted ">A3N 2026-2027</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Statut d'inscription</span><span class="preformatted ">INSCRIT</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Type de groupe</span><span class="preformatted ">PROMOTION</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Code</span><span class="preformatted ">A3_NANTES</span></td>
      </tr>
      <tr data-ri="1" class="ui-widget-content ui-datatable-odd CursorInitial" role="row">
        <td role="gridcell" class="TexAlLeft"><span class="ui-column-title">Groupe</span><span class="preformatted ">FISA3N 2026-2027</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Statut d'inscription</span><span class="preformatted ">INSCRIT</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Type de groupe</span><span class="preformatted ">PROMOTION</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Code</span><span class="preformatted ">CIPA3_NANTES</span></td>
      </tr>
      <tr data-ri="2" class="ui-widget-content ui-datatable-even CursorInitial" role="row">
        <td role="gridcell" class="TexAlLeft"><span class="ui-column-title">Groupe</span><span class="preformatted ">TD A3N</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Statut d'inscription</span><span class="preformatted ">INSCRIT</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Type de groupe</span><span class="preformatted ">TD</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Code</span><span class="preformatted ">TD1_A3N</span></td>
      </tr>
      <tr data-ri="3" class="ui-widget-content ui-datatable-odd CursorInitial" role="row">
        <td role="gridcell" class="TexAlLeft"><span class="ui-column-title">Groupe</span><span class="preformatted ">A2N 2024-2025</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Statut d'inscription</span><span class="preformatted ">RETIRE</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Type de groupe</span><span class="preformatted ">PROMOTION</span></td>
        <td role="gridcell" class=""><span class="ui-column-title">Code</span><span class="preformatted ">A2_NANTES</span></td>
      </tr>
    </tbody>
  </table>
</div>`;

describe("getRegistrations", () => {
    it("garde le type de groupe de chaque ligne inscrite", () => {
        expect(getRegistrations(REGISTRATIONS_HTML)).toEqual([
            { group: "A3N 2026-2027", type: "PROMOTION", code: "A3_NANTES" },
            {
                group: "FISA3N 2026-2027",
                type: "PROMOTION",
                code: "CIPA3_NANTES"
            },
            { group: "TD A3N", type: "TD", code: "TD1_A3N" }
        ]);
    });
});

describe("getPromotionRegistrations", () => {
    it("retourne uniquement les groupes PROMOTION inscrits", () => {
        const registrations = getPromotionRegistrations(REGISTRATIONS_HTML);
        expect(registrations).toEqual([
            { group: "A3N 2026-2027", type: "PROMOTION", code: "A3_NANTES" },
            {
                group: "FISA3N 2026-2027",
                type: "PROMOTION",
                code: "CIPA3_NANTES"
            }
        ]);
    });
});

// Événement de planning minimal pour un groupe d'apprenants donné
const makeEvent = (learners: string): PlanningEvent => ({
    id: "1",
    title: "Cours",
    subject: "Matière",
    room: "101",
    instructors: "Prof",
    learners,
    start: "2026-10-05T08:00:00+02:00",
    end: "2026-10-05T10:00:00+02:00",
    className: "COURS"
});

const makeNotes = (code: string): NotesList[] => [{ code, notes: [] }];

describe("profileFromRegistrations", () => {
    const registrations = getPromotionRegistrations(REGISTRATIONS_HTML);

    it("prend la promo dans la colonne Groupe, pas dans le code", () => {
        expect(
            profileFromRegistrations([
                {
                    group: "FISA5N 2026-2027",
                    type: "PROMOTION",
                    code: "CIPA5_NANTES"
                }
            ])
        ).toEqual({
            promo: "FISA5",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("se rabat sur le code quand le groupe n'a pas le format attendu", () => {
        expect(
            profileFromRegistrations([
                {
                    group: "Promotion spéciale 2026-2027",
                    type: "PROMOTION",
                    code: "CIR2_BREST"
                }
            ])
        ).toEqual({ promo: "CIR2", campus: "Brest", schoolYear: "2026-2027" });
    });

    it("plusieurs promotions : garde la plus fréquente du planning", () => {
        const planning = [
            makeEvent("FISA3N 2026-2027"),
            makeEvent("FISA3N 2026-2027"),
            makeEvent("A3N 2026-2027 / FISA3N 2026-2027")
        ];
        expect(profileFromRegistrations(registrations, planning)).toEqual({
            promo: "FISA3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("compte aussi le planning qui écrit le nom du campus en entier", () => {
        const planning = [
            makeEvent("A3 Nantes 2026-2027"),
            makeEvent("A3 Nantes 2026-2027"),
            makeEvent("FISA3N 2026-2027")
        ];
        expect(profileFromRegistrations(registrations, planning)?.promo).toBe(
            "A3"
        );
    });

    it("ignore le planning d'une année passée (#209)", () => {
        // Cours de l'an dernier encore en cache : FISA4 ne doit pas l'emporter
        const planning = [
            makeEvent("FISA4N 2025-2026"),
            makeEvent("FISA4N 2025-2026"),
            makeEvent("FISA5N 2026-2027")
        ];
        expect(
            profileFromRegistrations(
                [
                    {
                        group: "A5N 2026-2027",
                        type: "PROMOTION",
                        code: "A5_NANTES"
                    },
                    {
                        group: "FISA5N 2026-2027",
                        type: "PROMOTION",
                        code: "CIPA5_NANTES"
                    }
                ],
                planning
            )?.promo
        ).toBe("FISA5");
    });

    it("planning sans ces groupes : départage par les codes de notes", () => {
        expect(
            profileFromRegistrations(
                registrations,
                [],
                makeNotes("26_CIPA3N_A1_S5_ALGO_C_DS1")
            )?.promo
        ).toBe("FISA3");
    });

    it("sans indice : première promotion du tableau", () => {
        expect(profileFromRegistrations(registrations)).toEqual({
            promo: "A3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("ignore les groupes qui ne sont pas de type PROMOTION", () => {
        expect(
            profileFromRegistrations([
                { group: "CIR2N 2026-2027", type: "OPTION", code: "OPT_CIR2" },
                { group: "A3N 2026-2027", type: "PROMOTION", code: "A3_NANTES" }
            ])?.promo
        ).toBe("A3");
        expect(
            profileFromRegistrations([
                { group: "TD A3N", type: "TD", code: "TD1_A3N" }
            ])
        ).toBeNull();
    });

    describe("année scolaire en cours (décembre 2026)", () => {
        beforeEach(() => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 11, 11));
        });
        afterEach(() => jest.useRealTimers());

        it("une pré-inscription de l'an prochain ne l'emporte pas", () => {
            // Étudiant en A2 déjà inscrit en A3 pour 2027-2028
            expect(
                profileFromRegistrations([
                    {
                        group: "A3N 2027-2028",
                        type: "PROMOTION",
                        code: "A3_NANTES"
                    },
                    {
                        group: "A2N 2026-2027",
                        type: "PROMOTION",
                        code: "A2_NANTES"
                    }
                ])?.promo
            ).toBe("A2");
        });

        it("seule une année à venir : elle est gardée faute de mieux", () => {
            expect(
                profileFromRegistrations([
                    {
                        group: "A3N 2027-2028",
                        type: "PROMOTION",
                        code: "A3_NANTES"
                    }
                ])?.promo
            ).toBe("A3");
        });

        it("planning : les cours de l'an prochain ne l'emportent pas", () => {
            expect(
                profileFromPlanning([
                    makeEvent("A3N 2027-2028"),
                    makeEvent("A3N 2027-2028"),
                    makeEvent("A2N 2026-2027")
                ])?.promo
            ).toBe("A2");
        });
    });

    it("retourne null quand il n'y a aucune inscription promotion", () => {
        expect(profileFromRegistrations([])).toBeNull();
    });
});

describe("currentSchoolYear", () => {
    it("change d'année scolaire en août", () => {
        expect(currentSchoolYear(new Date(2026, 6, 31))).toBe("2025-2026");
        expect(currentSchoolYear(new Date(2026, 7, 1))).toBe("2026-2027");
        expect(currentSchoolYear(new Date(2027, 0, 15))).toBe("2026-2027");
    });
});

describe("profileFromPlanning", () => {
    it("reconnaît les groupes avec nom de campus", () => {
        expect(
            profileFromPlanning([makeEvent("CIR1 Nantes 2024-2025")])
        ).toEqual({ promo: "CIR1", campus: "Nantes", schoolYear: "2024-2025" });
    });

    it("garde l'année scolaire la plus récente du planning", () => {
        expect(
            profileFromPlanning([
                makeEvent("FISA4N 2025-2026"),
                makeEvent("FISA4N 2025-2026"),
                makeEvent("FISA5N 2026-2027")
            ])?.promo
        ).toBe("FISA5");
    });

    it("reconnaît les groupes sans nom de campus (lettre finale)", () => {
        expect(profileFromPlanning([makeEvent("FISA3N 2026-2027")])).toEqual({
            promo: "FISA3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });
});
