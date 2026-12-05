import { load } from "cheerio";
import { getCloserMonday } from "@/utils/date";
import { PlanningEvent } from "./types";

// Conversion du calendrier au format JSON
export function getJSONSchedule(xml: string): any[] {
    const parser = load(xml, {
        xmlMode: true
    });

    const updates = parser("update");
    for (const update of updates.toArray()) {
        const content = parser(update).text().trim();

        if (!content) {
            continue;
        }

        const looksLikeJson =
            (content.startsWith("{") && content.endsWith("}")) ||
            (content.startsWith("[") && content.endsWith("]"));

        if (!looksLikeJson) {
            continue;
        }

        try {
            const parsed = JSON.parse(content);

            if (Array.isArray(parsed)) {
                return parsed;
            }

            if (Array.isArray(parsed?.events)) {
                return parsed.events;
            }
        } catch {
            // Continue: une autre balise <update> peut contenir le vrai JSON
        }
    }

    // Certains retours du backend ne contiennent aucun événement (ex: "<br />")
    return [];
}

// On convertit la réponse du serveur XML en cours du planning
export function planningResponseToEvents(response: string): PlanningEvent[] {
    const json = getJSONSchedule(response);

    return json.map((event: any) => {
        // On récupère les informations des cours
        const eventInfo = event.title.split(" - ");

        let room = eventInfo[1].trim();
        // Pour les matières qui ne sont pas bien formatées par défaut...
        let subject = "";
        let title = "";
        if (eventInfo.length >= 9) {
            subject = eventInfo[eventInfo.length - 6].trim();
            title = eventInfo[eventInfo.length - 4].trim();
        } else {
            subject = eventInfo[eventInfo.length - 4].trim();
            title = eventInfo[eventInfo.length - 3].trim();
        }
        //On force la majuscule pour la première lettre du titre

        if (title) {
            title = title.charAt(0).toUpperCase() + title.slice(1);
        }

        let instructors = eventInfo[eventInfo.length - 2].trim();
        let learners = eventInfo[eventInfo.length - 1].trim();

        return {
            id: event.id,
            title,
            subject,
            room,
            instructors,
            learners,
            start: event.start,
            end: event.end,
            className: event.className
        };
    });
}

// On retrouve un cours dans une liste fraîchement récupérée depuis WebAurion
// Les identifiants sont régénérés à chaque chargement du planning: on compare donc les horaires
export function findEventInSchedule(
    events: PlanningEvent[],
    event: PlanningEvent
): PlanningEvent | undefined {
    const start = new Date(event.start).getTime();
    const end = new Date(event.end).getTime();

    const candidates = events.filter(
        (candidate) =>
            new Date(candidate.start).getTime() === start &&
            new Date(candidate.end).getTime() === end
    );
    if (candidates.length <= 1) {
        return candidates[0];
    }

    // Plusieurs cours sur le même créneau: on départage avec la salle puis le titre
    return (
        candidates.find(
            (candidate) =>
                candidate.room === event.room && candidate.title === event.title
        ) ||
        candidates.find((candidate) => candidate.title === event.title) ||
        candidates[0]
    );
}

// Détail d'un cours récupéré depuis la fenêtre Aurion (modaleDetail)
export type EventDetails = {
    description: string;
    // "Discipline" du panneau (ex: "Computer science")
    discipline: string;
    // "Type of instruction" / "Type d'enseignement" (ex: "COURSE", "TD")
    kind: string;
    // "Constitutes a test" / "Constitue une épreuve" = évaluation
    isTest: boolean;
};

export const EMPTY_EVENT_DETAILS: EventDetails = {
    description: "",
    discipline: "",
    kind: "",
    isTest: false
};

// Libellés du panneau de détail, la locale d'Aurion variant selon les comptes
const TYPE_INSTRUCTION_LABELS = [
    "type of instruction",
    "type d'enseignement",
    "type de cours",
    "nature de l'enseignement",
    "nature"
];
const TEST_LABELS = [
    "constitutes a test",
    "constitue une épreuve",
    "est une épreuve",
    "épreuve",
    "epreuve"
];

// On récupère le détail d'un cours depuis la réponse XML de la fenêtre d'un événement
// (description, discipline, type d'enseignement, indicateur d'épreuve)
export function getEventDetailsFromResponse(response: string): EventDetails {
    // Réponse vide ou invalide (ex: hors ligne)
    if (typeof response !== "string" || !response.trim()) {
        return EMPTY_EVENT_DETAILS;
    }

    const parser = load(response, {
        xmlMode: true
    });

    // Le détail du cours est renvoyé dans la balise <update id="form:modaleDetail">
    const modal = parser("update")
        .filter((_, element) =>
            (parser(element).attr("id") || "").endsWith("modaleDetail")
        )
        .first();

    const modalHtml = modal.text().trim();
    if (!modalHtml) {
        return EMPTY_EVENT_DETAILS;
    }

    const detailParser = load(modalHtml);
    const details = { ...EMPTY_EVENT_DETAILS };

    // Le détail est une suite de lignes "libellé / valeur" (div ou tableau selon les blocs)
    detailParser(".ui-grid-row, tr").each((_, row) => {
        const cells = detailParser(row).children(".ui-panelgrid-cell");
        if (cells.length < 2) {
            return;
        }
        const label = cells
            .eq(0)
            .text()
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
        const value = cells.eq(1).text().replace(/\s+/g, " ").trim();

        if (label.startsWith("description")) {
            details.description = value;
        } else if (label.startsWith("discipline")) {
            details.discipline = value;
        } else if (
            TYPE_INSTRUCTION_LABELS.some((term) => label.startsWith(term))
        ) {
            details.kind = value;
        } else if (TEST_LABELS.some((term) => label.startsWith(term))) {
            details.isTest = /^(oui|yes|vrai|true)/i.test(value);
        }
    });

    return details;
}

// On récupère les dates de début et de fin de la semaine (lundi 6h -> dimanche) contenant une date donnée
export function getWeekRange(date: Date): {
    startTimestamp: number;
    endTimestamp: number;
} {
    const startDate = new Date(date);
    const day = startDate.getDay();
    // Calculer la différence pour atteindre le lundi de la semaine (0 = dimanche)
    const daysToMonday = day === 0 ? -6 : 1 - day;
    startDate.setDate(startDate.getDate() + daysToMonday);
    startDate.setHours(6, 0, 0, 0);
    // Date de fin (dimanche de la même semaine, 6 jours après le début)
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);
    return {
        startTimestamp: startDate.getTime(),
        endTimestamp: endDate.getTime()
    };
}

// On récupère les dates de début et de fin de l'emploi du temps (par défaut, la semaine actuelle: 0)
export function getScheduleDates(weeksFromNow: number = 0): {
    startTimestamp: number;
    endTimestamp: number;
} {
    // Lundi de la semaine courante (le samedi reste sur sa semaine)
    const startDate = getCloserMonday(new Date());
    startDate.setDate(startDate.getDate() + weeksFromNow * 7); // Passer au lundi de la semaine correspondante
    // Date de fin (dimanche de la même semaine, 6 jours après le début)
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6); // Ajouter 6 jours
    // Convertir les dates en timestamp
    const startTimestamp = startDate.getTime();
    const endTimestamp = endDate.getTime();
    return { startTimestamp, endTimestamp };
}
