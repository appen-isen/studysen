import {
    absenceWindow,
    canJustify,
    coveredAbsenceIds,
    isCoveredBy,
    justificationDeadline,
    parseUnavailabilityDate,
    pendingJustificationIds,
    justificationReminders,
    formatDuration,
    formatTimeRange
} from "@/utils/absences";
import useAbsencesStore, {
    initializeAbsencesStore
} from "@/stores/absencesStore";
import { loadStateFromStorage } from "@/stores/storage";
import {
    absenceKind,
    buildMultipartBody,
    buildUnavailabilityParams,
    EVALUATION_LABEL,
    formatAurionDateTime,
    getAddButton,
    getConsultButton,
    getPageState,
    getFormErrors,
    getPartialViewState,
    isUnavailabilityForm,
    isUnavailabilityReadPage,
    parseAbsences,
    parseAurionDate,
    parseUnavailability,
    parseUnavailabilities,
    parseUnavailabilityForm,
    readPartialResponse,
    resolveReason
} from "@/webAurion/utils/AbsenceUtils";
import {
    ABSENCES_PAGE,
    ABSENCES_PAGE_EMPTY,
    ABSENCES_PAGE_FR,
    UNAVAILABILITY_FORM_ERROR_PAGE,
    UNAVAILABILITY_FORM_PAGE,
    UNAVAILABILITY_READ_PAGE
} from "@/webAurion/__fixtures__/aurionAbsences";

describe("absences page", () => {
    it("reads every absence with its reason, time slot and stable id", () => {
        const report = parseAbsences(ABSENCES_PAGE);
        expect(report.total).toBe(3);
        expect(report.totalDuration).toBe("7:30");
        expect(report.absences).toHaveLength(3);
        expect(report.absences[0]).toEqual({
            id: "21298088",
            date: "2026-12-03",
            dateLabel: "12/3/26",
            start: "17:30",
            end: "19:30",
            duration: "2:00",
            reason: "Unjustified absence",
            kind: "unjustified",
            course: "Japonese",
            instructor: "Marie MARTIN",
            discipline: "Foreign Language 2"
        });
        expect(report.absences[1].kind).toBe("late");
        expect(report.absences[2]).toMatchObject({
            kind: "justified",
            course: "",
            discipline: "External event",
            date: "2026-09-18"
        });
    });

    it("reads the French interface (day before month)", () => {
        const [absence] = parseAbsences(ABSENCES_PAGE_FR).absences;
        expect(absence).toMatchObject({
            id: "555",
            date: "2026-12-03",
            kind: "unjustified",
            course: "Linux S5",
            instructor: "Paul DURAND",
            discipline: "Linux",
            start: "08:00"
        });
    });

    it("returns an empty list when WebAurion has no record", () => {
        expect(parseAbsences(ABSENCES_PAGE_EMPTY)).toEqual({
            absences: [],
            total: 0,
            totalDuration: ""
        });
    });

    it("classifies reasons in both languages", () => {
        expect(absenceKind("Absence non justifiée")).toBe("unjustified");
        expect(absenceKind("Retard")).toBe("late");
        expect(absenceKind("Absence justifiée")).toBe("justified");
        expect(absenceKind("Stage")).toBe("other");
    });

    it("rejects impossible dates", () => {
        expect(parseAurionDate("13/40/26", true)).toBe("");
        expect(parseAurionDate("demain", false)).toBe("");
    });
});

describe("unavailability page", () => {
    it("reads the latest declaration shown in read mode", () => {
        expect(parseUnavailability(UNAVAILABILITY_READ_PAGE)).toEqual({
            start: "18/09/2026 08:00",
            end: "18/09/2026 19:00",
            reason: "Other",
            comment: "",
            proof: null
        });
        expect(getAddButton(UNAVAILABILITY_READ_PAGE)).toBe("form:j_idt228");
        expect(isUnavailabilityForm(UNAVAILABILITY_READ_PAGE)).toBe(false);
    });

    it("distinguishes an unavailability list from the read-only form", () => {
        const list = `<form id="form" action="/webAurion/faces/FormulaireIndisponibilite.xhtml">
            <button name="form:add"><span class="fa-plus"></span>Ajouter</button>
            <table><tbody><tr data-ri="0"><td>Indisponibilité</td></tr></tbody></table>
        </form>`;
        expect(isUnavailabilityReadPage(list)).toBe(false);
        expect(isUnavailabilityReadPage(UNAVAILABILITY_READ_PAGE)).toBe(true);
    });

    it("finds every field of the declaration form", () => {
        const form = parseUnavailabilityForm(UNAVAILABILITY_FORM_PAGE);
        expect(form).not.toBeNull();
        expect(form).toMatchObject({
            viewState: "-1295410324512018256:-3821850658784591776",
            startField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_0_input",
            endField:
                "form:tabPanelPrincipalFormulaireSupport:dateFin_indispo_input",
            reasonField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_2_input",
            reasonFocusField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_2_focus",
            reasonOptions: [
                { value: "12030120", label: "In the process of validation" }
            ],
            // Seul motif proposé : présélectionné
            defaultReason: "12030120",
            commentField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_4",
            validateButton: "form:j_idt218",
            upload: {
                componentId: "form:docUpload:0:ajouterDocument",
                inputName: "form:docUpload:0:ajouterDocument_input",
                extensions: ["jpg", "png", "pdf"]
            }
        });
        expect(form?.required).toEqual({
            start: true,
            end: true,
            reason: true,
            comment: true,
            proof: false
        });
        expect(form?.description).toBe("");
        expect(form?.hidden).toContainEqual(["form", "form"]);
        expect(form?.hidden).toContainEqual([
            "form:tabPanelPrincipalFormulaireSupport_activeIndex",
            "0"
        ]);
    });

    it("builds the validation request with WebAurion's date format", () => {
        const form = parseUnavailabilityForm(UNAVAILABILITY_FORM_PAGE)!;
        const params = buildUnavailabilityParams(form, {
            start: new Date(2026, 11, 3, 17, 30),
            end: new Date(2026, 11, 3, 19, 30),
            reason: "12030120",
            comment: "Rendez-vous médical"
        });
        expect(params.get(form.startField)).toBe("03/12/2026 17:30");
        expect(params.get(form.endField)).toBe("03/12/2026 19:30");
        expect(params.get(form.reasonField)).toBe("12030120");
        expect(params.get(form.commentField)).toBe("Rendez-vous médical");
        expect(params.get("form:j_idt218")).toBe("form:j_idt218");
        expect(params.get("javax.faces.ViewState")).toBe(form.viewState);
        // Case non cochée : absente de la requête, comme dans un navigateur
        expect(
            params.has(
                "form:tabPanelPrincipalFormulaireSupport:composant_0_3_input"
            )
        ).toBe(false);
    });

    it("reports WebAurion's validation messages", () => {
        expect(getFormErrors(UNAVAILABILITY_FORM_ERROR_PAGE)).toEqual([
            "Comment: Validation Error: Value is required."
        ]);
        expect(getFormErrors(UNAVAILABILITY_FORM_PAGE)).toEqual([]);
        const partial = `<?xml version='1.0' encoding='UTF-8'?><partial-response><changes><update id="form:docUpload"><![CDATA[<div class="ui-messages-error"><span class="ui-messages-error-summary">Invalid file type</span></div>]]></update><update id="j_id1:javax.faces.ViewState:0"><![CDATA[9:8]]></update></changes></partial-response>`;
        expect(getFormErrors(partial)).toEqual(["Invalid file type"]);
        expect(getPartialViewState(partial)).toBe("9:8");
    });

    it("formats dates with leading zeros", () => {
        expect(formatAurionDateTime(new Date(2027, 0, 5, 8, 5))).toBe(
            "05/01/2027 08:05"
        );
    });
});

describe("proof upload body", () => {
    it("encodes fields and the file as multipart/form-data", () => {
        const { body, contentType } = buildMultipartBody(
            [["form", "form"]],
            {
                field: "form:docUpload:0:ajouterDocument_input",
                name: "certificat.pdf",
                type: "application/pdf",
                bytes: new Uint8Array([37, 80, 68, 70])
            },
            "XYZ"
        );
        expect(contentType).toBe("multipart/form-data; boundary=XYZ");
        const text = new TextDecoder().decode(body);
        expect(text).toBe(
            '--XYZ\r\nContent-Disposition: form-data; name="form"\r\n\r\nform\r\n' +
                '--XYZ\r\nContent-Disposition: form-data; name="form:docUpload:0:ajouterDocument_input"; filename="certificat.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF\r\n--XYZ--\r\n'
        );
    });
});

jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn(async () => null),
    saveStateToStorage: jest.fn(),
    clearStateFromStorage: jest.fn()
}));

describe("absence helpers", () => {
    const [unjustified, late, justified] =
        parseAbsences(ABSENCES_PAGE).absences;

    it("formats durations the French way", () => {
        expect(formatDuration("2:00")).toBe("2 h");
        expect(formatDuration("1:30")).toBe("1 h 30");
        expect(formatDuration("0:45")).toBe("45 min");
    });

    it("only offers to justify absences and late arrivals", () => {
        expect(canJustify(unjustified)).toBe(true);
        expect(canJustify(late)).toBe(true);
        expect(canJustify(justified)).toBe(false);
    });

    it("prefills the declaration with the course time slot", () => {
        const { start, end } = absenceWindow(unjustified);
        expect(start).toEqual(new Date(2026, 11, 3, 17, 30));
        expect(end).toEqual(new Date(2026, 11, 3, 19, 30));
        expect(formatTimeRange(unjustified)).toBe("17:30 – 19:30");
    });

    it("falls back to the school day without a time slot", () => {
        const now = new Date(2026, 0, 5, 12, 0);
        const { start, end } = absenceWindow(null, now);
        expect(start).toEqual(new Date(2026, 0, 5, 8, 0));
        expect(end).toEqual(new Date(2026, 0, 5, 18, 0));
    });
});

describe("absences covered by a justification", () => {
    // Absence du 3 déc. 2026, 17:30 – 19:30 (voir le test ci-dessus)
    const [unjustified, late, justified] =
        parseAbsences(ABSENCES_PAGE).absences;
    const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

    it("reads WebAurion's declared period dates", () => {
        expect(parseUnavailabilityDate("18/09/2026 08:00")).toEqual(
            new Date(2026, 8, 18, 8, 0)
        );
        expect(parseUnavailabilityDate("pas une date")).toBeNull();
    });

    it("covers every absence of the declared period, with a small tolerance", () => {
        // Toute l'après-midi
        expect(isCoveredBy(unjustified, { start: at(13), end: at(20) })).toBe(true);
        // Horaires saisis arrondis (17:40 – 19:20)
        expect(isCoveredBy(unjustified, { start: at(17, 40), end: at(19, 20) })).toBe(true);
        // Seulement la première heure du cours : pas couverte
        expect(isCoveredBy(unjustified, { start: at(17, 30), end: at(18, 30) })).toBe(false);
        // Un autre jour
        expect(
            isCoveredBy(unjustified, {
                start: new Date(2026, 11, 4, 8),
                end: new Date(2026, 11, 4, 20)
            })
        ).toBe(false);
    });

    it("only reports absences that still need a justification", () => {
        const ids = coveredAbsenceIds([unjustified, justified], [
            { start: new Date(2020, 0, 1), end: new Date(2030, 0, 1) }
        ]);
        expect(ids).toContain(unjustified.id);
        expect(ids).not.toContain(justified.id);
    });

    it("treats an absence covered by a declaration made on WebAurion as pending", () => {
        const pending = pendingJustificationIds({
            absences: [unjustified, late],
            unavailabilities: [
                {
                    start: "03/12/2026 08:00",
                    end: "03/12/2026 20:00",
                    reason: "Maladie",
                    comment: "",
                    proof: null
                }
            ],
            submittedIds: []
        });
        expect(pending.has(unjustified.id)).toBe(true);
    });

    it("keeps absences justified from the app", () => {
        const pending = pendingJustificationIds({
            absences: [unjustified],
            unavailabilities: null,
            submittedIds: ["autre-absence"]
        });
        expect([...pending]).toEqual(["autre-absence"]);
    });
});

describe("new absence detection", () => {
    beforeEach(() => useAbsencesStore.getState().clearAbsences());

    it("stays silent on the first reading, then reports only new absences", () => {
        const report = parseAbsences(ABSENCES_PAGE);
        const first = { ...report, absences: report.absences.slice(1) };
        expect(useAbsencesStore.getState().applyReport(first)).toEqual([]);
        const fresh = useAbsencesStore.getState().applyReport(report);
        expect(fresh.map((absence) => absence.id)).toEqual(["21298088"]);
        expect(useAbsencesStore.getState().applyReport(report)).toEqual([]);
    });
});

describe("justification reminders", () => {
    const [unjustified] = parseAbsences(ABSENCES_PAGE).absences;

    it("sets the deadline 72 hours after the missed class", () => {
        // Cours du 3 déc. 2026, 17:30 – 19:30
        expect(justificationDeadline(unjustified)).toEqual(
            new Date(2026, 11, 6, 19, 30)
        );
    });

    it("reminds 48 h then 12 h before the deadline", () => {
        const reminders = justificationReminders(
            unjustified,
            new Date(2026, 11, 3, 20, 0)
        );
        expect(reminders).toEqual([
            { hoursLeft: 48, date: new Date(2026, 11, 4, 19, 30) },
            { hoursLeft: 12, date: new Date(2026, 11, 6, 7, 30) }
        ]);
    });

    it("skips reminders already past", () => {
        const reminders = justificationReminders(
            unjustified,
            new Date(2026, 11, 5, 12, 0)
        );
        expect(reminders.map((r) => r.hoursLeft)).toEqual([12]);
        expect(
            justificationReminders(unjustified, new Date(2026, 11, 7))
        ).toEqual([]);
    });
});

describe("default reason", () => {
    it("keeps the reason WebAurion preselects", () => {
        const page = UNAVAILABILITY_FORM_PAGE.replace(
            '<option value="" selected="selected"></option><option value="12030120">',
            '<option value=""></option><option value="777" selected="selected">Other</option><option value="12030120">'
        );
        expect(parseUnavailabilityForm(page)?.defaultReason).toBe("777");
    });
});

describe("add button and fallback reason", () => {
    it("finds the Add button outside the footer, by its label", () => {
        const page = `<form id="form"><div><button name="form:j_idt99" type="submit"><span class="ui-button-text">Ajouter</span></button></div></form>`;
        expect(getAddButton(page)).toBe("form:j_idt99");
    });

    it("sends WebAurion's default reason when none was chosen in the app", () => {
        const form = parseUnavailabilityForm(UNAVAILABILITY_FORM_PAGE)!;
        expect(resolveReason(form, "")).toBe("12030120");
        expect(resolveReason(form, "12030120")).toBe("12030120");
        expect(resolveReason(form, "inconnu")).toBe("12030120");
    });
});

describe("readPartialResponse", () => {
    const wrap = (changes: string) =>
        `<?xml version='1.0' encoding='UTF-8'?><partial-response id="j_id1"><changes>${changes}</changes></partial-response>`;

    it("renvoie la page entière quand la racine est mise à jour", () => {
        const response = readPartialResponse(
            wrap(
                `<update id="javax.faces.ViewRoot"><![CDATA[${UNAVAILABILITY_FORM_PAGE}]]></update>`
            )
        );
        expect(response.error).toBeNull();
        expect(isUnavailabilityForm(response.html)).toBe(true);
    });

    it("assemble les zones mises à jour, sans le ViewState", () => {
        const response = readPartialResponse(
            wrap(
                `<update id="form:Center"><![CDATA[<div class="formulaire en-lecture">ok</div>]]></update><update id="j_id1:javax.faces.ViewState:0"><![CDATA[1:2]]></update>`
            )
        );
        expect(response.html).toBe(
            '<div class="formulaire en-lecture">ok</div>'
        );
        expect(isUnavailabilityForm(response.html)).toBe(false);
    });

    it("lit les redirections et les erreurs JSF", () => {
        expect(
            readPartialResponse(
                `<partial-response><redirect url="/webAurion/faces/A.xhtml?a=1&amp;b=2"></redirect></partial-response>`
            ).redirect
        ).toBe("/webAurion/faces/A.xhtml?a=1&b=2");
        expect(
            readPartialResponse(
                `<partial-response><error><error-name>javax.faces.application.ViewExpiredException</error-name><error-message><![CDATA[View expired]]></error-message></error></partial-response>`
            ).error
        ).toBe("javax.faces.application.ViewExpiredException: View expired");
    });

    it("laisse passer une page HTML classique", () => {
        const response = readPartialResponse(UNAVAILABILITY_FORM_PAGE);
        expect(response.html).toBe(UNAVAILABILITY_FORM_PAGE);
        expect(response.redirect).toBeNull();
    });
});

describe("getPageState (liste « Mes indisponibilités »)", () => {
    // Liste affichée dès qu'il y a plusieurs déclarations : recherche, tableau, « Ajouter »
    const LIST_PAGE = `<html><body><form id="form" name="form" method="post" action="/webAurion/faces/FormulaireIndisponibilite.xhtml">
<input type="hidden" name="form" value="form">
<input id="form:largeurDivCenter" type="hidden" name="form:largeurDivCenter" value="">
<input id="form:search-texte" type="text" name="form:search-texte" value="">
<button id="form:search" name="form:search" type="submit"><span class="fa fa-search"></span>Rechercher</button>
<select name="form:j_idt120_input"><option value="a">A</option><option value="b">B</option></select>
<select name="form:j_idt121_input"><option value="x">X</option><option value="y" selected="selected">Y</option></select>
<input type="checkbox" name="form:coche" checked="checked"><input type="checkbox" name="form:pas-coche">
<input type="text" name="form:desactive" value="z" disabled="disabled">
<textarea name="form:note">texte</textarea>
<input type="file" name="form:fichier">
<button id="form:j_idt152" name="form:j_idt152" onclick='PrimeFaces.ab({s:"form:j_idt152"});return false;' type="submit"><span class="ui-button-icon-left ui-icon ui-c fa fa-plus"></span><span class="ui-button-text ui-c">Ajouter</span></button>
<div id="form:j_idt181" class="ui-datatable"><table><tbody><tr data-ri="0"><td>1</td></tr><tr data-ri="1"><td>2</td></tr></tbody></table></div>
<input id="form:j_idt181_selection" type="hidden" name="form:j_idt181_selection" value="">
<input type="hidden" name="javax.faces.ViewState" id="j_id1:javax.faces.ViewState:0" value="1:2" autocomplete="off">
</form></body></html>`;

    it("trouve « Ajouter » et renvoie tout le formulaire, comme le navigateur", () => {
        expect(getAddButton(LIST_PAGE)).toBe("form:j_idt152");
        const { viewState, hidden } = getPageState(LIST_PAGE);
        expect(viewState).toBe("1:2");
        expect(hidden).toEqual([
            ["form", "form"],
            ["form:largeurDivCenter", ""],
            ["form:search-texte", ""],
            ["form:j_idt120_input", "a"],
            ["form:j_idt121_input", "y"],
            ["form:coche", "on"],
            ["form:note", "texte"],
            ["form:j_idt181_selection", ""]
        ]);
    });
});

describe("brouillons de justification", () => {
    beforeEach(() => useAbsencesStore.getState().clearAbsences());

    it("garde la saisie par absence jusqu'à son effacement", () => {
        const draft = {
            start: "2026-12-03T16:30:00.000Z",
            end: "2026-12-03T18:30:00.000Z",
            reason: "12030120",
            comment: "Présent via Zoom",
            updatedAt: 1
        };
        const store = useAbsencesStore.getState();
        store.saveDraft("abs-1", draft);
        store.saveDraft("new", { ...draft, comment: "Autre" });
        expect(useAbsencesStore.getState().drafts["abs-1"]).toEqual(draft);

        useAbsencesStore.getState().clearDraft("abs-1");
        expect(useAbsencesStore.getState().drafts).toEqual({
            new: { ...draft, comment: "Autre" }
        });
    });

    it("efface les brouillons à la déconnexion", () => {
        useAbsencesStore.getState().saveDraft("abs-1", {
            start: "",
            end: "",
            reason: "",
            comment: "x",
            updatedAt: 1
        });
        useAbsencesStore.getState().clearAbsences();
        expect(useAbsencesStore.getState().drafts).toEqual({});
    });
});

describe("getConsultButton (liste « Mes indisponibilités »)", () => {
    it("renvoie le « Consulter » de la première ligne", () => {
        const page = `<form id="form"><button name="form:j_idt152"><span class="fa fa-plus"></span>Ajouter</button>
<table><tbody>
<tr data-ri="0"><td>18/09/2026</td><td><button name="form:j_idt181:0:j_idt209" type="submit"><span class="ui-icon fa fa-eye"></span><span>Consulter</span></button></td></tr>
<tr data-ri="1"><td>03/12/2026</td><td><button name="form:j_idt181:1:j_idt209" type="submit"><span class="ui-icon fa fa-eye"></span><span>Consulter</span></button></td></tr>
</tbody></table></form>`;
        expect(getConsultButton(page)).toBe("form:j_idt181:0:j_idt209");
    });

    it("renvoie null sur une fiche ou un formulaire", () => {
        expect(getConsultButton(UNAVAILABILITY_READ_PAGE)).toBeNull();
        expect(getConsultButton(UNAVAILABILITY_FORM_PAGE)).toBeNull();
    });
});

describe("formulaire d'indisponibilité en français", () => {
    // Mêmes champs que la page réelle de WebAurion en français
    const FR_FORM = UNAVAILABILITY_FORM_PAGE.replace(
        "Start of unavailability ",
        "Début d' indisponibilité "
    )
        .replace("End of unavailability ", "Fin d' indisponibilité ")
        .replace("Reason of unavailability ", "Motif d'indisponibilité ")
        .replace(
            '<span class="ev_libelle"> </span>',
            '<span class="ev_libelle">Une évaluation est planifiée pendant mon indisponibilité </span>'
        )
        .replace(">Comment </span>", ">Commentaire </span>")
        .replace("In the process of validation ", "En cours de validation ")
        .replace(
            "Allowed extensions :  jpg,png,pdf",
            "Extension(s) autorisée(s) :  jpg,png,pdf"
        )
        .replace(">Validate<", ">Valider ma saisie<");

    it("lit tous les champs, les formats et la case d'évaluation", () => {
        const form = parseUnavailabilityForm(FR_FORM);
        expect(form).toMatchObject({
            startField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_0_input",
            endField:
                "form:tabPanelPrincipalFormulaireSupport:dateFin_indispo_input",
            reasonOptions: [
                { value: "12030120", label: "En cours de validation" }
            ],
            commentField:
                "form:tabPanelPrincipalFormulaireSupport:composant_0_4",
            validateButton: "form:j_idt218",
            upload: { extensions: ["jpg", "png", "pdf"] },
            evaluationField: {
                name: "form:tabPanelPrincipalFormulaireSupport:composant_0_3_input",
                label: "Une évaluation est planifiée pendant mon indisponibilité"
            }
        });
    });

    it("donne un libellé à la case d'évaluation en anglais (vide sur WebAurion)", () => {
        expect(
            parseUnavailabilityForm(UNAVAILABILITY_FORM_PAGE)?.evaluationField
        ).toEqual({
            name: "form:tabPanelPrincipalFormulaireSupport:composant_0_3_input",
            label: EVALUATION_LABEL
        });
    });

    it("n'envoie la case que si elle est cochée", () => {
        const form = parseUnavailabilityForm(FR_FORM)!;
        const values = {
            start: new Date(2026, 11, 3, 17, 30),
            end: new Date(2026, 11, 3, 19, 30),
            reason: "12030120",
            comment: "Présent via Zoom"
        };
        const name = form.evaluationField!.name;
        expect(buildUnavailabilityParams(form, values).has(name)).toBe(false);
        expect(
            buildUnavailabilityParams(form, {
                ...values,
                evaluation: true
            }).get(name)
        ).toBe("on");
    });
});

describe("liste « Mes indisponibilités »", () => {
    // Même gabarit que les autres listes WebAurion (titres de colonne en mode « reflow »)
    const cell = (title: string, content: string) =>
        `<td role="gridcell"><span class="ui-column-title">${title}</span>${content}</td>`;
    const LIST = `<html><body><form id="form" action="/webAurion/faces/FormulaireIndisponibilite.xhtml"><div class="choixListe"><table role="grid"><thead><tr>
<th><span class="ui-column-title">Début d'indisponibilité</span></th><th><span class="ui-column-title">Fin d'indisponibilité</span></th><th><span class="ui-column-title">Motif d'indisponibilité</span></th><th><span class="ui-column-title">Commentaire</span></th><th colspan="2"><span class="ui-column-title">Documents</span></th><th><span class="ui-column-title"></span></th>
</tr></thead><tbody>
<tr data-ri="0">${cell("Début d'indisponibilité", "03/12/2026 17:30")}${cell("Fin d'indisponibilité", "03/12/2026 19:30")}${cell("Motif d'indisponibilité", "En cours de validation")}${cell("Commentaire", "Présent via Zoom")}<td></td>${cell("Documents", "certificat.pdf")}<td><button name="form:j_idt181:0:j_idt209"><span class="fa fa-eye"></span>Consulter</button></td></tr>
<tr data-ri="1">${cell("Début d'indisponibilité", "18/09/2026 08:00")}${cell("Fin d'indisponibilité", "18/09/2026 19:00")}${cell("Motif d'indisponibilité", "Autre")}${cell("Commentaire", "-")}<td></td>${cell("Documents", "Aucun document envoyé")}<td></td></tr>
</tbody></table></div></form></body></html>`;

    it("lit chaque déclaration dans l'ordre de WebAurion", () => {
        expect(parseUnavailabilities(LIST)).toEqual([
            {
                start: "03/12/2026 17:30",
                end: "03/12/2026 19:30",
                reason: "En cours de validation",
                comment: "Présent via Zoom",
                proof: "certificat.pdf",
                status: ""
            },
            {
                start: "18/09/2026 08:00",
                end: "18/09/2026 19:00",
                reason: "Autre",
                comment: "",
                proof: null,
                status: ""
            }
        ]);
    });

    it("lit la fiche d'une déclaration unique", () => {
        expect(parseUnavailabilities(UNAVAILABILITY_READ_PAGE)).toHaveLength(1);
    });

    it("ignore une page sans tableau de déclarations", () => {
        expect(parseUnavailabilities(UNAVAILABILITY_FORM_PAGE)).toEqual([]);
    });
});

describe("reprise des données enregistrées", () => {
    it("convertit l'ancienne déclaration unique en liste", async () => {
        const old = {
            start: "18/09/2026 08:00",
            end: "18/09/2026 19:00",
            reason: "Autre",
            comment: "",
            proof: null
        };
        (loadStateFromStorage as jest.Mock).mockResolvedValueOnce({
            report: null,
            unavailability: old,
            knownIds: null,
            lastFetched: null,
            submittedIds: []
        });
        await initializeAbsencesStore();
        expect(useAbsencesStore.getState().unavailabilities).toEqual([old]);
    });
});
