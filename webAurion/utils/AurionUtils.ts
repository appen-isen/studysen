import { load } from "cheerio";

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

// Section IDs come from the authenticated sidebar, not from a fixed campus ID.
export function getSidebarSectionId(
    html: string,
    label: string
): string | null {
    const parser = load(html);
    const item = parser(".ui-menuitem-text")
        .filter((_, el) => parser(el).text().trim() === label)
        .first();
    const classes = item.closest("li").attr("class") || "";
    return classes.match(/(?:^|\s)submenu_(\d+)(?:\s|$)/)?.[1] || null;
}

export function getJSFUpdateHtml(response: string): string {
    if (!response.includes("<partial-response")) return response;
    const parser = load(response, { xmlMode: true });
    return parser("update")
        .filter(
            (_, el) =>
                !(parser(el).attr("id") || "").includes("javax.faces.ViewState")
        )
        .map((_, el) => parser(el).text())
        .get()
        .join("\n");
}

export function getResponseViewState(response: string): string | undefined {
    const input = getViewState(response);
    if (input) return input;
    const parser = load(response, { xmlMode: true });
    return (
        parser("update")
            .filter((_, el) =>
                (parser(el).attr("id") || "").includes("javax.faces.ViewState")
            )
            .first()
            .text()
            .trim() || undefined
    );
}

// Only the photo widget on the current user's information page is eligible.
export function getProfilePhotoPath(html: string): string | null {
    const parser = load(html);
    const src = parser('img[id$=":photo"]').first().attr("src");
    if (!src) return null;
    try {
        const url = new URL(
            src,
            "https://web.isen-ouest.fr/webAurion/faces/Planning.xhtml"
        );
        if (
            url.origin !== "https://web.isen-ouest.fr" ||
            !url.pathname.startsWith("/webAurion/") ||
            url.username ||
            url.password
        )
            return null;
        return url.pathname + url.search;
    } catch {
        return null;
    }
}

/**
 * Extrait le sidebar_menuid correspondant à un texte donné dans le menu.
 * @param {string} html - Le contenu HTML à parser
 * @param {string} label - Le texte du menu à rechercher (ex: "Mon planning" ou "Mes notes")
 * @returns {string|null} Le sidebar_menuid correspondant, ou null si non trouvé
 */
export function getSidebarMenuId(html: string, label: string): string | null {
    const parser = load(html);

    // Cherche le span dont le texte commence par `label`
    const span = parser("span.ui-menuitem-text")
        .filter((_, el) => {
            const text = parser(el).text().trim();
            return text.startsWith(label);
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
