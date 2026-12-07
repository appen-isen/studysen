import { load, type CheerioAPI } from "cheerio";
import {
    formatAurionDateTime,
    getHiddenFields,
    parseUpload,
    type FormUpload,
    type ReasonOption
} from "./AbsenceUtils";

// Rubrique « Mes expériences internationales » de WebAurion (périodes FISE) :
// la liste « Mes périodes FISE » (ChoixEvenementDUnFormulaire.xhtml) et le
// formulaire « Saisir une période FISE » (FormulaireEvenement.xhtml).

// ─── Liste « Mes périodes FISE » ────────────────────────────────────────────

// Oui / non / non renseigné (case vide, valeur inconnue)
export type Flag = "yes" | "no" | "unknown";

export type InternationalPeriod = {
    id: string;
    frame: string; // Cadre : « Stage M1 », « S8 Académique »...
    country: string;
    weeks: string; // Durée (en semaines), telle qu'affichée
    period: string; // Période, telle qu'affichée
    accepted: Flag;
    validated: Flag;
    documents: string; // Texte de la colonne Documents ("" si aucun)
};

type Column =
    | "frame"
    | "country"
    | "weeks"
    | "period"
    | "accepted"
    | "validated"
    | "documents";

function columnRole(title: string): Column | null {
    if (/cadre|frame|context/i.test(title)) return "frame";
    if (/pays|country/i.test(title)) return "country";
    if (/dur[ée]e|duration|weeks/i.test(title)) return "weeks";
    if (/p[ée]riode|period/i.test(title)) return "period";
    if (/accept/i.test(title)) return "accepted";
    if (/valid/i.test(title)) return "validated";
    if (/document/i.test(title)) return "documents";
    return null;
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

// Valeur d'une case Acceptée / Validée : texte, icône ou case cochée
function readFlag($: CheerioAPI, cell: ReturnType<CheerioAPI>): Flag {
    const text = clean(cell.text()).toLowerCase();
    if (/^(oui|yes|o|y|x|✓|✔|vrai|true)$/.test(text)) return "yes";
    if (/^(non|no|n|faux|false)$/.test(text)) return "no";
    const classes = cell
        .find("[class]")
        .toArray()
        .map((el) => $(el).attr("class") ?? "")
        .join(" ");
    if (/fa-check|ui-icon-check|caractere_coche_on/.test(classes)) return "yes";
    if (/fa-times|fa-close|fa-ban|fa-xmark/.test(classes)) return "no";
    if (/[☑✅]/.test(text)) return "yes";
    if (/[☐❌]/.test(text)) return "no";
    return "unknown";
}

// Page de liste d'événements (moteur de recherche + tableau)
export function isEventList(html: string): boolean {
    return load(html)(".choixListe").length > 0;
}

// Périodes déclarées, dans l'ordre de WebAurion (vide si « Aucun enregistrement »)
export function parseInternationalPeriods(html: string): InternationalPeriod[] {
    const $ = load(html);
    const table = $(".choixListe table").first();
    if (!table.length) return [];

    // Position de chaque colonne, en tenant compte des en-têtes sur plusieurs colonnes
    const columns = new Map<Column, { at: number; span: number }>();
    let position = 0;
    table.find("thead th").each((_, th) => {
        const role = columnRole(clean($(th).find(".ui-column-title").text()));
        const span = Number($(th).attr("colspan") ?? 1) || 1;
        if (role && !columns.has(role))
            columns.set(role, { at: position, span });
        position += span;
    });

    return table
        .find("tbody tr[data-ri]")
        .toArray()
        .map((row, index) => {
            const cells = $(row).children("td");
            // Cellule(s) de la colonne (Documents s'étend sur deux cellules)
            const cell = (role: Column) => {
                const column = columns.get(role);
                return column === undefined
                    ? null
                    : cells.slice(column.at, column.at + column.span);
            };
            const text = (role: Column) => {
                const found = cell(role);
                // Colonne en mode « reflow » : le titre est répété dans la cellule
                return found
                    ? clean(
                          found
                              .clone()
                              .find(".ui-column-title")
                              .remove()
                              .end()
                              .text()
                      )
                    : "";
            };
            const flag = (role: Column) => {
                const found = cell(role);
                if (!found) return "unknown" as Flag;
                found.find(".ui-column-title").remove();
                return readFlag($, found);
            };
            const period = text("period");
            const country = text("country");
            const frame = text("frame");
            return {
                id:
                    $(row).attr("data-rk") ||
                    `${index}|${period}|${country}|${frame}`,
                frame,
                country,
                weeks: text("weeks"),
                period,
                accepted: flag("accepted"),
                validated: flag("validated"),
                documents: text("documents")
            };
        });
}

// ─── Formulaire « Saisir une période FISE » ─────────────────────────────────

export type FieldKind = "select" | "date" | "text" | "textarea";
// Rôle reconnu d'après le libellé (le reste du formulaire est affiché tel quel)
export type FieldRole = "start" | "end" | "weeks" | null;

export type EventField = {
    name: string; // nom du champ envoyé à WebAurion
    focusName: string | null; // champ « _focus » d'une liste PrimeFaces
    label: string;
    kind: FieldKind;
    role: FieldRole;
    required: boolean;
    options: ReasonOption[]; // listes uniquement, sans l'option vide
    section: string; // bandeau qui précède le champ (« Dates », « Description »)
};

export type EventForm = {
    viewState: string;
    hidden: [string, string][];
    fields: EventField[];
    validateButton: string;
    upload: FormUpload | null;
    proofLabel: string; // « Justificatif (convention, contrat...) »
};

// Ce que l'écran de saisie doit savoir du formulaire
export type EventFormInfo = Pick<EventForm, "fields" | "proofLabel"> & {
    acceptsProof: boolean;
};

function fieldRole(label: string): FieldRole {
    if (/^(d[ée]but|start)/i.test(label)) return "start";
    if (/^(fin|end)\b/i.test(label)) return "end";
    if (/dur[ée]e|duration|weeks|semaines/i.test(label)) return "weeks";
    return null;
}

export function parseEventForm(html: string): EventForm | null {
    const $ = load(html);
    const form = $(".formulaire.pas-en-lecture").first();
    if (!form.length) return null;

    const fields: EventField[] = [];
    let section = "";
    form.find(".ligne").each((_, line) => {
        const separator = clean(
            $(line).find(".composant-separateur-text").text()
        );
        if (separator) {
            section = separator;
            return;
        }
        const label = clean($(line).find("span.ev_libelle").first().text());
        const control = $(line).find(".colonne2").first();
        if (!label || !control.length) return;
        const required =
            /\*/.test($(line).find(".colonne1").text()) ||
            control.find('[aria-required="true"]').length > 0;
        const base = { label, role: fieldRole(label), required, section };

        const select = control.find("select[name]").first();
        if (select.length) {
            fields.push({
                ...base,
                kind: "select",
                name: select.attr("name")!,
                focusName:
                    control.find('input[name$="_focus"]').attr("name") ?? null,
                options: select
                    .find("option")
                    .toArray()
                    .map((option) => ({
                        value: $(option).attr("value") ?? "",
                        label: clean($(option).text())
                    }))
                    .filter((option) => option.value !== "")
            });
            return;
        }
        const calendar = control.find(".ui-calendar input[name]").first();
        if (calendar.length) {
            fields.push({
                ...base,
                kind: "date",
                name: calendar.attr("name")!,
                focusName: null,
                options: []
            });
            return;
        }
        const textarea = control.find("textarea[name]").first();
        if (textarea.length) {
            fields.push({
                ...base,
                kind: "textarea",
                name: textarea.attr("name")!,
                focusName: null,
                options: []
            });
            return;
        }
        const input = control.find('input[type="text"][name]').first();
        if (input.length) {
            fields.push({
                ...base,
                kind: "text",
                name: input.attr("name")!,
                focusName: null,
                options: []
            });
        }
        // Sinon : valeur en lecture seule (commentaire du responsable), ignorée
    });

    const validateButton = $('[id="form:footerToolBar"] button')
        .filter((_, el) => $(el).find(".fa-check").length > 0)
        .first()
        .attr("name");
    if (!validateButton || fields.length === 0) return null;

    return {
        ...getHiddenFields(html),
        fields,
        validateButton,
        upload: parseUpload($),
        proofLabel: clean(
            $('[id="form:docUpload_data"] tr').first().find("td").first().text()
        ).replace(/\s*\*\s*$/, "")
    };
}

// Valeur saisie : texte, valeur d'option ou date
export type EventValues = Record<string, string | Date | undefined>;

// Envoi complet, comme le navigateur : chaque champ, même vide
export function buildEventParams(
    form: EventForm,
    values: EventValues
): URLSearchParams {
    const params = new URLSearchParams();
    for (const [name, value] of form.hidden) params.append(name, value);
    for (const field of form.fields) {
        const value = values[field.name];
        if (field.focusName) params.append(field.focusName, "");
        params.append(
            field.name,
            value instanceof Date
                ? formatAurionDateTime(value)
                : (value ?? "").trim()
        );
    }
    params.append(form.validateButton, form.validateButton);
    params.append("javax.faces.ViewState", form.viewState);
    return params;
}

// Champs obligatoires laissés vides (libellés), avant tout envoi
export function missingEventFields(
    fields: EventField[],
    values: EventValues
): string[] {
    return fields
        .filter((field) => {
            if (!field.required) return false;
            const value = values[field.name];
            return value instanceof Date ? false : !value?.trim();
        })
        .map((field) => field.label);
}

// Durée en semaines entières entre deux dates (au moins 1)
export function weeksBetween(start: Date, end: Date): number {
    const days = (end.getTime() - start.getTime()) / 86_400_000;
    return Math.max(1, Math.ceil(days / 7));
}
