import { load } from "cheerio";
import type { RoomBooking } from "@/utils/freeRooms";
import { getJSONSchedule } from "./PlanningUtils";

// Campus proposés (libellés de la rubrique "Plannings des salles")
export const ROOM_CAMPUSES = [
    "Brest",
    "Caen",
    "Nantes",
    "Paris",
    "Rennes"
] as const;
export type RoomCampus = (typeof ROOM_CAMPUSES)[number];

export type AurionRoom = {
    // Clé de ligne WebAurion (data-rk), utilisée pour sélectionner la salle
    id: string;
    name: string;
};

export type RoomList = {
    rooms: AurionRoom[];
    // Nombre total de salles (le tableau n'en affiche que 20 par page)
    rowCount: number;
};

// Espaces multiples ("A1_44  ISEN") et casse ignorés pour comparer les noms
export function normalizeRoomName(name: string): string {
    return name.replace(/\s+/g, " ").trim().toLowerCase();
}

function parseRows(
    parser: ReturnType<typeof load>,
    scope?: ReturnType<ReturnType<typeof load>>
): AurionRoom[] {
    const rows = scope ? scope.find("tr[data-rk]") : parser("tr[data-rk]");
    const rooms: AurionRoom[] = [];
    rows.each((_, row) => {
        const id = parser(row).attr("data-rk");
        const name = parser(row)
            .find("td.TexAlLeft span.preformatted")
            .first()
            .text()
            .replace(/\s+/g, " ")
            .trim();
        if (id && name) rooms.push({ id, name });
    });
    return rooms;
}

// Identifiant du tableau des salles et nombre total de lignes
export function getRoomTableInfo(html: string): {
    tableId: string;
    rowCount: number | null;
} {
    const id = html.match(
        /PrimeFaces\.cw\("DataTable","[^"]*",\{id:"form:(j_idt\d+)"/
    );
    const count = html.match(/rowCount:(\d+)/);
    return {
        tableId: id ? id[1] : "j_idt181",
        rowCount: count ? Number(count[1]) : null
    };
}

// Bouton "Voir planning" de la page de choix des salles
export function getShowPlanningButtonName(html: string): string | null {
    const name = load(html)("#form\\:footerToolBar button")
        .first()
        .attr("name");
    return name ?? null;
}

// Champ caché du formulaire (ex. "form:idInit")
export function getHiddenFieldValue(html: string, name: string): string {
    return load(html)(`input[name="${name}"]`).first().attr("value") ?? "";
}

// Salles listées sur la page de choix d'un campus
export function parseRoomList(html: string): RoomList {
    const rooms = parseRows(load(html));
    const { rowCount } = getRoomTableInfo(html);
    return { rooms, rowCount: rowCount ?? rooms.length };
}

// Réponse AJAX de pagination du tableau (balise <update> du tableau)
export function parseRoomListPartial(xml: string): AurionRoom[] {
    const parser = load(xml, { xmlMode: true });
    const rooms: AurionRoom[] = [];
    parser("update").each((_, update) => {
        const content = parser(update).text();
        if (!content.includes("data-rk")) return;
        const inner = load(content);
        rooms.push(...parseRows(inner));
    });
    return rooms;
}

// Réservations d'un planning de salles. Le titre d'un cours se termine par la
// salle ("08h00 - 10h00 - COURS - Matière - Cours - Enseignant - A2_38 ISEN") :
// on la retrouve parmi les salles connues, car certains noms contiennent " - ".
export function parseRoomBookings(
    xml: string,
    roomNames: string[]
): RoomBooking[] {
    const known = roomNames
        .map((name) => ({ name, key: ` - ${normalizeRoomName(name)}` }))
        .sort((a, b) => b.key.length - a.key.length);

    const bookings: RoomBooking[] = [];
    for (const event of getJSONSchedule(xml)) {
        if (!event?.title || !event.start || !event.end) continue;
        const title = ` ${normalizeRoomName(String(event.title))}`;
        const room = known.find((candidate) => title.endsWith(candidate.key));
        if (!room) continue;
        bookings.push({
            room: room.name,
            start: event.start,
            end: event.end
        });
    }
    return bookings;
}

// Semaine ISO au format attendu par WebAurion ("50-2026")
export function isoWeekLabel(date: Date): string {
    const d = new Date(
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
    );
    const weekday = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - weekday);
    const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
    return `${week}-${d.getUTCFullYear()}`;
}
