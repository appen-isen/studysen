jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import { getPromotionRegistrations } from "@/webAurion/utils/AurionUtils";
import {
    profileFromPlanning,
    profileFromRegistrations,
    StudentProfile
} from "@/utils/studentProfile";
import { PlanningEvent } from "@/webAurion/utils/types";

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

describe("getPromotionRegistrations", () => {
    it("retourne uniquement les groupes PROMOTION inscrits", () => {
        const registrations = getPromotionRegistrations(REGISTRATIONS_HTML);
        expect(registrations).toEqual([
            { group: "A3N 2026-2027", code: "A3_NANTES" },
            { group: "FISA3N 2026-2027", code: "CIPA3_NANTES" }
        ]);
    });
});

describe("profileFromRegistrations", () => {
    const registrations = getPromotionRegistrations(REGISTRATIONS_HTML);

    it("déduit promo, campus et année du code et du groupe", () => {
        expect(profileFromRegistrations(registrations)).toEqual({
            promo: "A3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("départage plusieurs promotions grâce à la promo déduite", () => {
        const hint: StudentProfile = {
            promo: "CIPA3",
            campus: "Nantes"
        };
        expect(profileFromRegistrations(registrations, hint)).toEqual({
            promo: "CIPA3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("matche aussi le hint sur la promo du groupe (planning)", () => {
        // Le planning donne "FISA3" (groupe) là où le code donne "CIPA3"
        const hint: StudentProfile = {
            promo: "FISA3",
            campus: "Nantes"
        };
        expect(profileFromRegistrations(registrations, hint)).toEqual({
            promo: "CIPA3",
            campus: "Nantes",
            schoolYear: "2026-2027"
        });
    });

    it("retourne null quand il n'y a aucune inscription promotion", () => {
        expect(profileFromRegistrations([])).toBeNull();
    });
});

describe("profileFromPlanning", () => {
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

    it("reconnaît les groupes avec nom de campus", () => {
        expect(
            profileFromPlanning([makeEvent("CIR1 Nantes 2024-2025")])
        ).toEqual({ promo: "CIR1", campus: "Nantes", schoolYear: "2024-2025" });
    });

    it("reconnaît les groupes sans nom de campus (lettre finale)", () => {
        expect(
            profileFromPlanning([makeEvent("FISA3N 2026-2027")])
        ).toEqual({ promo: "FISA3", campus: "Nantes", schoolYear: "2026-2027" });
    });
});
