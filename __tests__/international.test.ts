import {
    INTERNATIONAL_EMPTY_LIST_PAGE,
    INTERNATIONAL_FORM_PAGE,
    INTERNATIONAL_LIST_PAGE
} from "@/webAurion/__fixtures__/aurionInternational";
import {
    buildEventParams,
    isEventList,
    missingEventFields,
    parseEventForm,
    parseInternationalPeriods,
    weeksBetween
} from "@/webAurion/utils/InternationalUtils";
import { isUnavailabilityForm } from "@/webAurion/utils/AbsenceUtils";
import useInternationalStore, {
    restoreDraftValues,
    sameValues
} from "@/stores/internationalStore";

const F = "form:tabPanelPrincipalFormulaireSupport:";

describe("Mes périodes FISE", () => {
    it("reconnaît la liste, même vide", () => {
        expect(isEventList(INTERNATIONAL_EMPTY_LIST_PAGE)).toBe(true);
        expect(
            parseInternationalPeriods(INTERNATIONAL_EMPTY_LIST_PAGE)
        ).toEqual([]);
        expect(isEventList(INTERNATIONAL_FORM_PAGE)).toBe(false);
    });

    it("lit chaque période et son statut", () => {
        expect(parseInternationalPeriods(INTERNATIONAL_LIST_PAGE)).toEqual([
            {
                id: "501",
                frame: "Stage M1",
                country: "Irlande",
                weeks: "12",
                period: "02/06/2026 - 29/08/2026",
                accepted: "yes",
                validated: "yes",
                documents: "Convention de stage"
            },
            {
                id: "1|26/01/2027 - 31/05/2027|Japon|S8 Académique",
                frame: "S8 Académique",
                country: "Japon",
                weeks: "18",
                period: "26/01/2027 - 31/05/2027",
                accepted: "unknown",
                validated: "no",
                documents: ""
            }
        ]);
    });
});

describe("Saisir une période FISE", () => {
    const form = parseEventForm(INTERNATIONAL_FORM_PAGE)!;

    it("lit tous les champs dans l'ordre, avec leur section", () => {
        expect(isUnavailabilityForm(INTERNATIONAL_FORM_PAGE)).toBe(true);
        expect(
            form.fields.map(({ label, kind, role, required, section }) => [
                label,
                kind,
                role,
                required,
                section
            ])
        ).toEqual([
            ["Mon campus", "select", null, true, ""],
            ["Responsable Yncréa Ouest", "select", null, true, ""],
            ["Début", "date", "start", true, "Dates"],
            ["Fin", "date", "end", true, "Dates"],
            ["Durée (en semaines)", "text", "weeks", true, "Dates"],
            ["Détails sur l'expérience", "textarea", null, true, "Description"],
            ["Site Web", "text", null, false, "Description"],
            ["Dans quel cadre ?", "select", null, true, "Description"],
            ["Pays", "select", null, true, "Description"],
            [
                "Type de justificatif",
                "select",
                null,
                false,
                "Commentaire du responsable Yncréa Ouest"
            ]
        ]);
        expect(form.fields[8].options).toEqual([
            { value: "97217", label: "Irlande" },
            { value: "127369", label: "Japon" }
        ]);
        expect(form.validateButton).toBe("form:j_idt218");
        expect(form.upload?.inputName).toBe(
            "form:docUpload:0:ajouterDocument_input"
        );
        expect(form.proofLabel).toBe(
            "Justificatif (convention, contrat, attestation des hôtes, bulletin de notes...)"
        );
    });

    it("envoie chaque champ comme le navigateur", () => {
        const values = {
            [`${F}composant_0_0_input`]: "3358783",
            [`${F}composant_0_1_input`]: "7026900",
            [`${F}composant_0_3_input`]: new Date(2026, 5, 2, 0, 0),
            [`${F}composant_0_4_input`]: new Date(2026, 7, 29, 0, 0),
            [`${F}composant_0_5`]: " 12 ",
            [`${F}composant_0_7`]: "Stage à Dublin",
            [`${F}composant_0_9_input`]: "298300",
            [`${F}composant_0_10_input`]: "97217"
        };
        const params = buildEventParams(form, values);
        expect(params.get(`${F}composant_0_3_input`)).toBe("02/06/2026 00:00");
        expect(params.get(`${F}composant_0_5`)).toBe("12");
        expect(params.get(`${F}composant_0_10_focus`)).toBe("");
        // Champ facultatif laissé vide : envoyé vide
        expect(params.get(`${F}composant_0_8`)).toBe("");
        expect(params.get(`${F}composant_0_13_input`)).toBe("");
        expect(params.get("form:j_idt218")).toBe("form:j_idt218");
        expect(params.get("javax.faces.ViewState")).toBe(
            "-8813995093873950709:-7642958272547270056"
        );
        expect(missingEventFields(form.fields, values)).toEqual([]);
    });

    it("liste les champs obligatoires vides", () => {
        expect(
            missingEventFields(form.fields, {
                [`${F}composant_0_3_input`]: new Date(),
                [`${F}composant_0_4_input`]: new Date()
            })
        ).toEqual([
            "Mon campus",
            "Responsable Yncréa Ouest",
            "Durée (en semaines)",
            "Détails sur l'expérience",
            "Dans quel cadre ?",
            "Pays"
        ]);
    });

    it("calcule la durée en semaines entamées", () => {
        expect(weeksBetween(new Date(2026, 5, 2), new Date(2026, 7, 29))).toBe(
            13
        );
        expect(weeksBetween(new Date(2026, 5, 2), new Date(2026, 5, 2))).toBe(
            1
        );
    });
});

describe("brouillon « Partir à l'international »", () => {
    const form = parseEventForm(INTERNATIONAL_FORM_PAGE)!;
    const country = `${F}composant_0_10_input`;
    const start = `${F}composant_0_3_input`;
    const details = `${F}composant_0_7`;

    beforeEach(() => useInternationalStore.getState().clearDraft());

    it("garde la saisie, dates comprises, jusqu'à son effacement", () => {
        const date = new Date(2026, 5, 2);
        useInternationalStore
            .getState()
            .saveDraft(
                { [country]: "97217", [start]: date, [details]: "Dublin" },
                true
            );
        const draft = useInternationalStore.getState().draft!;
        expect(draft.weeksEdited).toBe(true);
        expect(restoreDraftValues(draft, form.fields)).toEqual({
            [country]: "97217",
            [start]: date,
            [details]: "Dublin"
        });
        useInternationalStore.getState().clearDraft();
        expect(useInternationalStore.getState().draft).toBeNull();
    });

    it("écarte les valeurs que le formulaire ne propose plus", () => {
        const draft = {
            values: {
                [country]: "pays-supprime",
                [start]: "pas une date",
                "form:champ-disparu": "x",
                [details]: { date: "2026-06-02T00:00:00.000Z" }
            },
            weeksEdited: false,
            updatedAt: 1
        };
        expect(restoreDraftValues(draft, form.fields)).toEqual({});
    });

    it("compare deux saisies, dates à la milliseconde", () => {
        const a = { [start]: new Date(2026, 5, 2), [details]: "" };
        expect(sameValues(a, { [start]: new Date(2026, 5, 2) })).toBe(true);
        expect(sameValues(a, { [start]: new Date(2026, 5, 3) })).toBe(false);
        expect(sameValues(a, { ...a, [details]: "Dublin" })).toBe(false);
    });
});

jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn(async () => null),
    saveStateToStorage: jest.fn(),
    clearStateFromStorage: jest.fn()
}));
