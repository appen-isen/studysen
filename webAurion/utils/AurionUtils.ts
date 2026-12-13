import { load } from "cheerio";
import { genderFromCivility } from "@/utils/avatar";

// --- Menus WebAurion ---
// La langue de l'interface dépend du compte : on accepte les libellés français et anglais.
export const MENU_LABELS = {
    notes: ["Mes notes", "My grades", "My marks"],
    planning: ["Mon planning", "My planning", "My schedule", "My timetable"],
    personalInfo: [
        "Mes informations personnelles",
        "Mes informations",
        "Informations personnelles",
        "Mes données personnelles",
        "My personal information",
        "My information"
    ],
    registrations: [
        // Libellé de WebAurion ISEN Ouest (menu Scolarité)
        "Mes inscriptions année en cours",
        "Mes inscriptions de l'année en cours",
        "Inscriptions de l'année en cours",
        "My current year registrations"
    ],
    unavailability: [
        "Mes indisponibilités",
        "My unavailability",
        "My unavailabilities"
    ],
    absences: ["Mes absences", "My absences"],
    // Mes expériences internationales
    internationalPeriods: [
        "Mes périodes FISE",
        "Mes périodes",
        "My FISE periods",
        "My periods"
    ],
    internationalForm: [
        "Saisir une période FISE",
        "Saisir une période",
        "Enter a FISE period",
        "Enter an FISE period",
        "Enter a period",
        "Add a period"
    ]
} as const;

// Entrées d'un sous-menu de la barre latérale, dans l'ordre (libellé + identifiant)
export function getSidebarMenuItems(
    html: string
): { label: string; id: string }[] {
    const parser = load(html);
    const items: { label: string; id: string }[] = [];
    parser("span.ui-menuitem-text").each((_, el) => {
        const onclick = parser(el).closest("a").attr("onclick") ?? "";
        const match = onclick.match(/'form:sidebar_menuid':'([^']+)'/);
        if (match)
            items.push({ label: parser(el).text().trim(), id: match[1] });
    });
    return items;
}

// Adresse d'envoi du formulaire principal d'une page ("/faces/MesAbsences.xhtml"), sans le préfixe /webAurion
export function getFormAction(html: string): string | null {
    const action = load(html)("form#form").attr("action");
    if (!action) return null;
    const path = action
        .replace(/^https?:\/\/[^/]+/, "")
        .replace(/^\/webAurion/, "");
    return path.startsWith("/") ? path.split(";")[0] : null;
}

// Rubriques de la barre latérale (identifiants WebAurion ISEN Ouest)
export const SIDEBAR_SUBMENUS = {
    schooling: "291906", // Scolarité / Schooling
    account: "291850", // Mon compte / My account
    international: "1791829", // Mes expériences internationales / My international experiences
    rooms: "317228" // Plannings des salles
} as const;

// --- Page "Mes informations personnelles" (TeacherPage.xhtml) ---
// Seules la photo d'identité et la civilité sont lues. Les autres données de la
// page (emails, téléphones, adresses, parents, date de naissance...) ne sont
// jamais extraites ni enregistrées.

// Adresse de la photo d'identité (contenu dynamique PrimeFaces, lié à la session)
export function getProfilePhotoSrc(html: string): string | null {
    const src = load(html)('img[id$=":photo"]').attr("src");
    return src ? src.trim() : null;
}

// Civilité (Monsieur / Madame) de la fiche personnelle, si WebAurion l'affiche :
// première valeur reconnue après un libellé « Civilité / Title / Sexe / Sex / Genre »
// (ISEN Ouest, en anglais : « Sex » → « Male »)
export function getProfileGender(html: string): "male" | "female" | null {
    const parser = load(html);
    let afterLabel = false;
    for (const el of parser(
        'span.ev_libelle, [class*="composant-type"], option[selected], .colonne2 > span'
    ).toArray()) {
        const node = parser(el);
        const text = node.text().trim();
        if (node.is("span.ev_libelle")) {
            afterLabel = /civilit|^title$|^sexe?$|gender|genre/i.test(text);
            continue;
        }
        if (!afterLabel || !text) continue;
        const gender = genderFromCivility(text);
        if (gender) return gender;
    }
    return null;
}

// --- Page "Mes inscriptions de l'année en cours" ---

// Ligne d'inscription : groupe affiché ("FISA3N 2026-2027"), type de groupe
// ("PROMOTION", "TD"...) et code ("CIPA3_NANTES").
// Seules les lignes de type PROMOTION déterminent la promo de l'étudiant.
export type AurionRegistration = {
    group: string;
    type: string;
    code?: string;
};

// Type de groupe PROMOTION (libellé identique en français et en anglais)
export function isPromotionRegistration({ type }: AurionRegistration): boolean {
    return /promotion/i.test(type);
}

// Lignes du tableau des inscriptions dont le statut est INSCRIT (ou son
// équivalent anglais), quel que soit le type de groupe
export function getRegistrations(html: string): AurionRegistration[] {
    const parser = load(html);
    const registrations: AurionRegistration[] = [];
    parser("tr[data-ri]").each((_, row) => {
        // Chaque cellule porte son nom de colonne (mode reflow PrimeFaces) :
        // <td><span class="ui-column-title">Groupe</span><span class="preformatted">A3N 2026-2027</span></td>
        const record: Record<string, string> = {};
        parser(row)
            .find("td")
            .each((_, cell) => {
                const label = parser(cell)
                    .find("span.ui-column-title")
                    .text()
                    .trim();
                const value = parser(cell)
                    .find("span.preformatted")
                    .text()
                    .trim();
                if (label) record[label] = value;
            });
        const group = record["Groupe"] ?? record["Group"] ?? "";
        const status =
            record["Statut d'inscription"] ??
            record["Registration status"] ??
            "";
        const type = record["Type de groupe"] ?? record["Group type"] ?? "";
        const code = record["Code"] ?? "";
        if (/inscrit|registered|enrolled/i.test(status) && group) {
            registrations.push({ group, type, code });
        }
    });
    return registrations;
}

// Inscriptions de type PROMOTION uniquement
export function getPromotionRegistrations(html: string): AurionRegistration[] {
    return getRegistrations(html).filter(isPromotionRegistration);
}

// --- Tableaux PrimeFaces génériques (reflow) ---

// En-têtes + lignes d'un tableau de données Aurion
export type AurionTable = {
    headers: string[];
    rows: string[][];
};

// Premier tableau .ui-datatable de la page : les cellules portent leur valeur
// dans span.preformatted et le nom de colonne dans span.ui-column-title
export function getDataTable(html: string): AurionTable | null {
    const parser = load(html);
    const headers: string[] = [];
    const rows: string[][] = [];
    parser(".ui-datatable")
        .first()
        .each((_, table) => {
            parser(table)
                .find("th span.ui-column-title")
                .each((_, el) => {
                    headers.push(parser(el).text().trim());
                });
            parser(table)
                .find("tr[data-ri]")
                .each((_, row) => {
                    const cells: string[] = [];
                    parser(row)
                        .find("td")
                        .each((_, cell) => {
                            const value = parser(cell)
                                .find("span.preformatted")
                                .text()
                                .trim();
                            cells.push(value || parser(cell).text().trim());
                        });
                    if (cells.some((cell) => cell !== "")) rows.push(cells);
                });
        });
    return rows.length ? { headers, rows } : null;
}

// --- Authentification unique ISEN (Keycloak, protocole CAS) ---
// Depuis 2026, /webAurion/ redirige vers auth3.isen-ouest.fr/realms/ISEN
// qui affiche le formulaire #kc-form-login.

// Vrai si la page est le formulaire de connexion Keycloak
export function isKeycloakLoginPage(html: string): boolean {
    return load(html)("form#kc-form-login").length > 0;
}

// Vrai si une requête de données aboutit sur une page de connexion : la session
// WebAurion a expiré (WebAurion ou l'ISEN redirigent alors vers leur formulaire).
// Détection peu coûteuse (sans analyser le HTML) : elle s'applique à chaque réponse.
export function isLoginResponse(url: string, html: string): boolean {
    if (
        /\/realms\/[^/]+\/(?:protocol|login-actions)\/|\/faces\/Login\.xhtml|\/webAurion\/login(?:[?#]|$)/i.test(
            url
        )
    ) {
        return true;
    }
    if (html.includes("kc-form-login") || html.includes("formulaireSpring")) {
        return true;
    }
    // Requête Ajax JSF : la redirection vers la connexion est dans la réponse partielle
    return /<partial-response[\s\S]*<redirect\s+url="[^"]*(?:Login\.xhtml|\/login|\/realms\/)/i.test(
        html
    );
}

// Adresse d'envoi du formulaire Keycloak (contient un session_code à usage unique)
export function getKeycloakLoginAction(html: string): string | null {
    const action = load(html)("form#kc-form-login").attr("action");
    return action ? action.trim() : null;
}

// Adresse complète d'une redirection (en-tête Location absolu ou relatif)
export function resolveRedirectUrl(
    location: string,
    currentUrl: string
): string {
    if (/^https?:\/\//i.test(location)) return location;
    const origin = currentUrl.match(/^https?:\/\/[^/]+/i)?.[0] ?? "";
    if (location.startsWith("//")) {
        return currentUrl.split(":")[0] + ":" + location;
    }
    if (location.startsWith("/")) return origin + location;
    // Relatif au dossier de l'adresse courante (sans paramètres)
    const path = currentUrl.split(/[?#]/)[0];
    return path.slice(0, path.lastIndexOf("/") + 1) + location;
}

// Vrai si le message Keycloak concerne l'identifiant ou le mot de passe
// ("Nom d'utilisateur ou mot de passe invalide.", "Invalid username or password.")
export function isInvalidCredentialsMessage(message: string): boolean {
    return /invalide|invalid|incorrect/i.test(message);
}

// Message d'erreur affiché par Keycloak (identifiants invalides, compte bloqué...)
export function getKeycloakError(html: string): string | null {
    const parser = load(html);
    const text = parser("#input-error, .kc-feedback-text, .alert-error")
        .first()
        .text()
        .trim();
    return text || null;
}

// Extraction du ViewState de la page HTML (obligatoire pour effectuer une requête)
export function getViewState(html: string): string | undefined {
    const parser = load(html);
    //On recherche l'élément input avec l'attribut name="javax.faces.ViewState"
    const inputElement = parser('input[name="javax.faces.ViewState"]');

    if (inputElement.length > 0) {
        //On récupère la valeur de l'attribut value
        const viewState = inputElement.attr("value");
        return viewState;
    }
    return undefined;
}

// Paramètres nécessaires pour effectuer une requête avec le backend Java Server Faces (JSF)
// Form ID : ID du formulaire (Récupérable avec BurpSuite / Inspecteur de requêtes)
// Render ID : ID de l'élément à mettre à jour (Récupérable avec BurpSuite / Inspecteur de requêtes)
export function getJSFFormParams(
    formId: string,
    renderId: string,
    viewState: string
): URLSearchParams {
    const params = new URLSearchParams();
    params.append("javax.faces.partial.ajax", "true");
    params.append("javax.faces.source", `form:${formId}`);
    params.append("javax.faces.partial.execute", `form:${formId}`);
    params.append("javax.faces.partial.render", `form:${renderId}`);
    params.append(`form:${formId}`, `form:${formId}`);
    params.append("form", "form");
    params.append("javax.faces.ViewState", viewState);
    return params;
}

// Paramètres nécessaires pour déclencher un comportement (behavior) sur un composant JSF
// Utilisé pour simuler une interaction de l'utilisateur (ex: le clic sur un cours du calendrier)
// Source ID : ID du composant qui déclenche l'événement
// Render IDs : IDs des éléments à mettre à jour (sans le préfixe "form:")
// Behavior event : nom de l'événement côté serveur (ex: "eventSelect")
export function getJSFBehaviorParams(
    sourceId: string,
    renderIds: string[],
    behaviorEvent: string,
    viewState: string
): URLSearchParams {
    const params = new URLSearchParams();
    params.append("javax.faces.partial.ajax", "true");
    params.append("javax.faces.source", `form:${sourceId}`);
    params.append("javax.faces.partial.execute", `form:${sourceId}`);
    params.append(
        "javax.faces.partial.render",
        renderIds.map((renderId) => `form:${renderId}`).join(" ")
    );
    params.append("javax.faces.behavior.event", behaviorEvent);
    params.append("javax.faces.partial.event", behaviorEvent);
    params.append("form", "form");
    params.append("javax.faces.ViewState", viewState);
    return params;
}

// Récupération du prénom / nom de l'utilisateur lors de la connexion
export function getName(html: string): string {
    const parser = load(html);
    //On recherche de l'élément qui contient le prénom et le nom
    const usernameElement = parser("li.ui-widget-header > h3");
    if (usernameElement.length > 0) {
        //On récupère le texte contenu dans l'élément
        const username = usernameElement.text();
        return username;
    }
    return "";
}

/**
 * Extrait le sidebar_menuid correspondant à un texte donné dans le menu.
 * @param {string} html - Le contenu HTML à parser
 * @param {string} label - Le texte du menu à rechercher (ex: "Mon planning" ou "Mes notes")
 * @returns {string|null} Le sidebar_menuid correspondant, ou null si non trouvé
 */
// Libellé de menu comparable : minuscules, sans accents ni ponctuation, sans
// les petits mots qui varient d'une version de WebAurion à l'autre
export function normalizeMenuLabel(label: string): string {
    return label
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[’']/g, " ")
        .replace(/[^a-z0-9]+/g, " ")
        .split(" ")
        .filter(
            (word) =>
                word && !["de", "l", "la", "le", "du", "des"].includes(word)
        )
        .join(" ");
}

export function getSidebarMenuId(
    html: string,
    label: string | readonly string[]
): string | null {
    const parser = load(html);
    // Libellés acceptés (WebAurion s'affiche en français ou en anglais selon le compte)
    const labels = typeof label === "string" ? [label] : label;

    // Cherche le span dont le texte commence par l'un des libellés, sans tenir
    // compte des majuscules, accents, apostrophes ni de « de l' » / « du »
    // (« Mes inscriptions année en cours » = « Mes inscriptions de l'année en cours »)
    const wanted = labels.map(normalizeMenuLabel);
    const span = parser("span.ui-menuitem-text")
        .filter((_, el) => {
            const text = normalizeMenuLabel(parser(el).text());
            return wanted.some((candidate) => text.startsWith(candidate));
        })
        .first();

    if (!span.length) {
        // Non trouvé
        return null;
    }

    // Trouve l’attribut onclick du lien parent
    const onclick = span.closest("a").attr("onclick");
    if (!onclick) {
        // Non trouvé
        return null;
    }

    // Extrait la valeur form:sidebar_menuid:'X_Y'
    const match = onclick.match(/'form:sidebar_menuid':'([^']+)'/);
    return match ? match[1] : null;
}

function extractCalendarIdFromFieldName(fieldName: string): string | null {
    const match = fieldName.match(/form:(j_idt\d+)_/);
    return match ? match[1] : null;
}

// Récupère l'ID dynamique du widget planning (ex: j_idt119)
export function getPlanningCalendarId(html: string): string | null {
    const parser = load(html);

    const startFieldName = parser('input[name^="form:j_idt"][name$="_start"]')
        .first()
        .attr("name");
    if (startFieldName) {
        const id = extractCalendarIdFromFieldName(startFieldName);
        if (id) return id;
    }

    const viewFieldName = parser('input[name^="form:j_idt"][name$="_view"]')
        .first()
        .attr("name");
    if (viewFieldName) {
        const id = extractCalendarIdFromFieldName(viewFieldName);
        if (id) return id;
    }

    return null;
}

// Conversion de l'objet URLSearchParams en HashMap pour Rust (application de bureau)
export function paramsToHashMap(params: URLSearchParams) {
    return Object.fromEntries(params.entries());
}
