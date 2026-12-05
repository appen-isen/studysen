import { load, type CheerioAPI } from "cheerio";

// Pages WebAurion « Mes absences » (MesAbsences.xhtml) et « Mes indisponibilités »
// (FormulaireIndisponibilite.xhtml). L'interface est en français ou en anglais
// selon le compte : les colonnes et les champs sont reconnus par mots-clés.

// ─── Absences ────────────────────────────────────────────────────────────────

export type AbsenceKind = "unjustified" | "late" | "justified" | "other";

export type Absence = {
    id: string; // clé de ligne WebAurion (data-rk), stable d'une synchro à l'autre
    date: string; // aaaa-mm-jj ("" si illisible)
    dateLabel: string; // texte affiché par WebAurion
    start: string; // "17:30" ("" si absent)
    end: string;
    duration: string; // "2:00"
    reason: string; // libellé WebAurion
    kind: AbsenceKind;
    course: string;
    instructor: string;
    discipline: string;
};

export type AbsencesReport = {
    absences: Absence[];
    total: number;
    totalDuration: string; // "10:30" ("" si absent)
};

type AbsenceColumn =
    | Exclude<keyof Absence, "id" | "kind" | "start" | "end" | "dateLabel">
    | "timetable";

// Ordre important : "Motif d'absence" contient "absence", "Cours" précède "Course"
const COLUMN_PATTERNS: [AbsenceColumn, RegExp][] = [
    ["reason", /reason|motif/i],
    ["duration", /duration|dur[ée]e/i],
    ["timetable", /timetable|horaire/i],
    ["instructor", /instructor|intervenant|enseignant|professeur/i],
    ["discipline", /discipline|mati[èe]re/i],
    ["course", /course|cours/i],
    ["date", /^date/i]
];

function columnOf(title: string): AbsenceColumn | null {
    for (const [column, pattern] of COLUMN_PATTERNS) {
        if (pattern.test(title)) return column;
    }
    return null;
}

// Catégorie d'après le motif ("Absence non justifiée", "Unjustified absence", "Retard"...)
export function absenceKind(reason: string): AbsenceKind {
    if (/non[\s-]?justifi|unjustified|not justified/i.test(reason))
        return "unjustified";
    if (/retard|late|d[ée]part|departure/i.test(reason)) return "late";
    if (/justifi/i.test(reason)) return "justified";
    return "other";
}

// "12/3/26" (anglais : m/j/aa) ou "03/12/2026" (français : jj/mm/aaaa) → "2026-12-03"
export function parseAurionDate(text: string, english: boolean): string {
    const match = text.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (!match) return "";
    let [, a, b, y] = match;
    const [month, day] = english ? [a, b] : [b, a];
    if (y.length === 2) y = `20${y}`;
    const m = Number(month);
    const d = Number(day);
    if (m < 1 || m > 12 || d < 1 || d > 31) return "";
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Valeur d'une cellule en mode « reflow » : le titre de colonne est répété dans la cellule
function cellValue($: CheerioAPI, cell: Parameters<CheerioAPI>[0]): string {
    const node = $(cell).clone();
    node.find("span.ui-column-title").remove();
    return node.text().replace(/\s+/g, " ").trim();
}

export function parseAbsences(html: string): AbsencesReport {
    const $ = load(html);
    // Tableau des absences : celui qui a une colonne de durée
    const table = $(".ui-datatable")
        .filter((_, el) =>
            $(el)
                .find("th span.ui-column-title")
                .toArray()
                .some((th) => columnOf($(th).text().trim()) === "duration")
        )
        .first();
    const headers = table
        .find("th span.ui-column-title")
        .toArray()
        .map((th) => $(th).text().trim());
    const english = headers.some((h) => /reason|duration|timetable/i.test(h));

    const absences: Absence[] = [];
    table.find("tr[data-ri]").each((index, row) => {
        const values: Partial<Record<AbsenceColumn, string>> = {};
        $(row)
            .find("td")
            .each((cellIndex, cell) => {
                const title =
                    $(cell).find("span.ui-column-title").text().trim() ||
                    headers[cellIndex] ||
                    "";
                const column = columnOf(title);
                if (column && values[column] === undefined) {
                    values[column] = cellValue($, cell);
                }
            });
        const dateLabel = values.date ?? "";
        const [start = "", end = ""] = (values.timetable ?? "")
            .split(/\s*[-–]\s*/)
            .map((part) => part.trim());
        const reason = values.reason ?? "";
        absences.push({
            id:
                $(row).attr("data-rk") ||
                `${dateLabel}-${values.timetable ?? index}`,
            date: parseAurionDate(dateLabel, english),
            dateLabel,
            start: /^\d{1,2}:\d{2}$/.test(start) ? start : "",
            end: /^\d{1,2}:\d{2}$/.test(end) ? end : "",
            duration: values.duration ?? "",
            reason,
            kind: absenceKind(reason),
            course: values.course ?? "",
            instructor: values.instructor ?? "",
            discipline: values.discipline ?? ""
        });
    });

    const totalText = $('[id="form:nbrAbs"]').text().trim();
    return {
        absences,
        total: totalText
            ? Number(totalText) || absences.length
            : absences.length,
        totalDuration: $('[id="form:dureeAbs"]').text().trim()
    };
}

// ─── Indisponibilités (lecture) ─────────────────────────────────────────────

export type Unavailability = {
    start: string; // "18/09/2026 08:00", tel qu'affiché par WebAurion
    end: string;
    reason: string;
    comment: string;
    proof: string | null; // nom du justificatif envoyé, null si aucun
};

type FieldRole = "start" | "end" | "reason" | "comment";

function fieldRole(label: string): FieldRole | null {
    if (/start|d[ée]but/i.test(label)) return "start";
    if (/\bend\b|\bfin\b/i.test(label)) return "end";
    if (/reason|motif/i.test(label)) return "reason";
    if (/comment/i.test(label)) return "comment";
    return null;
}

const NO_DOCUMENT = /no document|aucun document/i;

// Déclaration affichée en lecture (WebAurion ne montre que la plus récente) ; null si aucune
export function parseUnavailability(html: string): Unavailability | null {
    const $ = load(html);
    const form = $(".formulaire.en-lecture").first();
    if (!form.length) return null;

    const values: Partial<Record<FieldRole, string>> = {};
    form.find(".ligne").each((_, line) => {
        const role = fieldRole(
            $(line).find("span.ev_libelle").first().text().trim()
        );
        if (!role) return;
        const value = $(line).find(".colonne2 > span").first().text().trim();
        values[role] = value === "-" ? "" : value;
    });
    if (!values.start) return null;

    // Justificatif : 2e cellule de la ligne « Proof of unavailability »
    const proofCell = $('[id="form:docUpload_data"] tr')
        .first()
        .find("td")
        .eq(1);
    const proofText = proofCell.text().replace(/\s+/g, " ").trim();
    return {
        start: values.start,
        end: values.end ?? "",
        reason: values.reason ?? "",
        comment: values.comment ?? "",
        proof: proofText && !NO_DOCUMENT.test(proofText) ? proofText : null
    };
}

// ─── Formulaire de déclaration ──────────────────────────────────────────────

export type ReasonOption = { value: string; label: string };

export type UnavailabilityForm = {
    viewState: string;
    hidden: [string, string][]; // champs cachés du formulaire JSF (hors ViewState)
    startField: string;
    endField: string;
    reasonField: string;
    reasonFocusField: string | null;
    reasonOptions: ReasonOption[];
    // Motif présélectionné par WebAurion ; à défaut, le seul motif proposé ("" sinon)
    defaultReason: string;
    commentField: string;
    validateButton: string;
    upload: {
        componentId: string;
        inputName: string;
        extensions: string[];
    } | null;
    // Champs marqués obligatoires par WebAurion (étoile rouge ou aria-required)
    required: Record<FieldRole | "proof", boolean>;
    // Textes d'aide rédigés par l'ISEN dans le formulaire ("" si absents)
    description: string;
    proofDescription: string;
};

// Ce que l'écran de déclaration doit savoir du formulaire WebAurion
export type UnavailabilityFormInfo = Pick<
    UnavailabilityForm,
    | "reasonOptions"
    | "defaultReason"
    | "required"
    | "description"
    | "proofDescription"
>;

// Champs cachés et ViewState d'une page JSF
function hiddenFields($: CheerioAPI): {
    viewState: string;
    hidden: [string, string][];
} {
    let viewState = "";
    const hidden: [string, string][] = [];
    $('form#form input[type="hidden"]').each((_, el) => {
        const name = $(el).attr("name");
        if (!name) return;
        const value = $(el).attr("value") ?? "";
        if (name === "javax.faces.ViewState") viewState = value;
        else hidden.push([name, value]);
    });
    if (!viewState)
        viewState =
            $('input[name="javax.faces.ViewState"]').attr("value") ?? "";
    return { viewState, hidden };
}

// Bouton « Add / Ajouter » de la page en lecture (icône +) ; null si absent
export function getAddButton(html: string): string | null {
    const $ = load(html);
    // Icône « + » ou libellé « Add / Ajouter », où que soit le bouton dans la page
    const button = $("form#form button[name], form button[name]")
        .filter(
            (_, el) =>
                $(el).find(".fa-plus").length > 0 ||
                /^(add|ajouter)\b/i.test($(el).text().trim())
        )
        .first();
    return button.attr("name") ?? null;
}

// Motif à envoyer : celui choisi s'il existe dans le formulaire, sinon celui par défaut
export function resolveReason(
    form: UnavailabilityForm,
    chosen: string
): string {
    return form.reasonOptions.some((option) => option.value === chosen)
        ? chosen
        : form.defaultReason;
}

// Page en lecture : champs à renvoyer pour cliquer sur « Add »
export function getPageState(html: string) {
    return hiddenFields(load(html));
}

export function isUnavailabilityForm(html: string): boolean {
    return load(html)(".formulaire.pas-en-lecture").length > 0;
}

export function parseUnavailabilityForm(
    html: string
): UnavailabilityForm | null {
    const $ = load(html);
    const form = $(".formulaire.pas-en-lecture").first();
    if (!form.length) return null;

    const fields: Partial<Record<FieldRole, string>> = {};
    let reasonFocusField: string | null = null;
    let reasonOptions: ReasonOption[] = [];
    let selectedReason = "";
    const required: Record<FieldRole | "proof", boolean> = {
        start: false,
        end: false,
        reason: false,
        comment: false,
        proof: false
    };
    form.find(".ligne").each((_, line) => {
        const role = fieldRole(
            $(line).find("span.ev_libelle").first().text().trim()
        );
        if (!role) return;
        const control = $(line).find(".colonne2");
        required[role] =
            /\*/.test($(line).find(".colonne1").text()) ||
            control.find('[aria-required="true"]').length > 0;
        if (role === "reason") {
            const select = control.find("select").first();
            fields.reason = select.attr("name");
            reasonFocusField =
                control.find('input[name$="_focus"]').attr("name") ?? null;
            selectedReason =
                select.find("option[selected]").first().attr("value") ?? "";
            reasonOptions = select
                .find("option")
                .toArray()
                .map((option) => ({
                    value: $(option).attr("value") ?? "",
                    label: $(option).text().trim()
                }))
                .filter((option) => option.value !== "");
        } else if (role === "comment") {
            fields.comment = control
                .find("textarea, input[type=text]")
                .first()
                .attr("name");
        } else {
            fields[role] = control
                .find("input[type=text]")
                .first()
                .attr("name");
        }
    });

    const validateButton = $('[id="form:footerToolBar"] button')
        .filter((_, el) => $(el).find(".fa-check").length > 0)
        .first()
        .attr("name");
    if (
        !fields.start ||
        !fields.end ||
        !fields.reason ||
        !fields.comment ||
        !validateButton
    ) {
        return null;
    }

    const fileInput = $('[id="form:docUpload"] input[type="file"]').first();
    const inputName = fileInput.attr("name");
    // Bloc « Allowed extensions : jpg,png,pdf » (texte propre au bloc, sans ses voisins)
    const extensionsText =
        $('[id="form:docUpload"] div')
            .toArray()
            .map((el) => $(el).clone().children().remove().end().text())
            .join(" ")
            .match(/extensions?\s*:\s*([\w ,]+)/i)?.[1] ?? "";
    const upload = inputName
        ? {
              componentId: inputName.replace(/_input$/, ""),
              inputName,
              extensions: extensionsText
                  .split(",")
                  .map((ext) => ext.trim().toLowerCase())
                  .filter(Boolean)
          }
        : null;

    // Justificatif obligatoire : étoile dans la ligne du document à envoyer
    required.proof = /\*/.test(
        $('[id="form:docUpload_data"] tr').first().find("td").first().text()
    );
    const text = (selector: string) =>
        $(selector).first().text().replace(/\s+/g, " ").trim();

    return {
        ...hiddenFields($),
        required,
        description: text(".texte_description_general"),
        proofDescription: text(".texte_description_upload_document"),
        startField: fields.start,
        endField: fields.end,
        reasonField: fields.reason,
        reasonFocusField,
        reasonOptions,
        defaultReason:
            selectedReason ||
            (reasonOptions.length === 1 ? reasonOptions[0].value : ""),
        commentField: fields.comment,
        validateButton,
        upload
    };
}

// Format attendu par les calendriers WebAurion (identique à l'affichage en lecture)
export function formatAurionDateTime(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export type UnavailabilityValues = {
    start: Date;
    end: Date;
    reason: string; // valeur d'une ReasonOption
    comment: string;
};

// Envoi complet du formulaire (POST classique, comme un clic sur « Validate » sans script)
export function buildUnavailabilityParams(
    form: UnavailabilityForm,
    values: UnavailabilityValues
): URLSearchParams {
    const params = new URLSearchParams();
    for (const [name, value] of form.hidden) params.append(name, value);
    params.append(form.startField, formatAurionDateTime(values.start));
    params.append(form.endField, formatAurionDateTime(values.end));
    if (form.reasonFocusField) params.append(form.reasonFocusField, "");
    params.append(form.reasonField, values.reason);
    params.append(form.commentField, values.comment);
    params.append(form.validateButton, form.validateButton);
    params.append("javax.faces.ViewState", form.viewState);
    return params;
}

// Messages d'erreur affichés par WebAurion (page complète ou réponse partielle)
export function getFormErrors(html: string): string[] {
    const $ = load(html, { xmlMode: false });
    const messages = new Set<string>();
    $(
        ".ui-messages-error-summary, .ui-messages-error-detail, .ui-message-error-detail, .ui-message-error-summary"
    ).each((_, el) => {
        const text = $(el).text().trim();
        if (text) messages.add(text);
    });
    // Réponse partielle JSF : le HTML est dans des sections CDATA
    if (!messages.size && html.includes("<partial-response")) {
        for (const match of html.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)) {
            getFormErrors(match[1]).forEach((m) => messages.add(m));
        }
    }
    return [...messages];
}

// Nouveau ViewState renvoyé par une réponse partielle JSF (sinon null)
export function getPartialViewState(xml: string): string | null {
    const match = xml.match(
        /<update id="[^"]*javax\.faces\.ViewState[^"]*"><!\[CDATA\[([^\]]*)\]\]>/
    );
    return match ? match[1] : null;
}

// ─── Envoi de fichier (multipart/form-data) ─────────────────────────────────

export type UploadFile = { name: string; type: string; bytes: Uint8Array };

export function buildMultipartBody(
    fields: [string, string][],
    file: { field: string } & UploadFile,
    boundary = `----StudysenBoundary${Math.random().toString(16).slice(2)}`
): { body: Uint8Array; contentType: string } {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const safe = (value: string) =>
        value.replace(/"/g, "%22").replace(/\r|\n/g, " ");
    for (const [name, value] of fields) {
        parts.push(
            encoder.encode(
                `--${boundary}\r\nContent-Disposition: form-data; name="${safe(name)}"\r\n\r\n${value}\r\n`
            )
        );
    }
    parts.push(
        encoder.encode(
            `--${boundary}\r\nContent-Disposition: form-data; name="${safe(file.field)}"; filename="${safe(file.name)}"\r\nContent-Type: ${file.type}\r\n\r\n`
        )
    );
    parts.push(file.bytes);
    parts.push(encoder.encode(`\r\n--${boundary}--\r\n`));

    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const body = new Uint8Array(length);
    let offset = 0;
    for (const part of parts) {
        body.set(part, offset);
        offset += part.length;
    }
    return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}
