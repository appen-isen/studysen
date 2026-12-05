import {
    absenceWindow,
    canJustify,
    justificationDeadline,
    justificationReminders,
    formatDuration,
    formatTimeRange
} from "@/utils/absences";
import useAbsencesStore from "@/stores/absencesStore";
import {
    absenceKind,
    buildMultipartBody,
    buildUnavailabilityParams,
    formatAurionDateTime,
    getAddButton,
    getFormErrors,
    getPartialViewState,
    isUnavailabilityForm,
    parseAbsences,
    parseAurionDate,
    parseUnavailability,
    parseUnavailabilityForm,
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
