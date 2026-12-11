import type { RoomOccupancy } from "@/utils/freeRooms";
import type Session from "@/webAurion/api/Session";
import { generateDemoPlanning } from "@/webAurion/utils/demo";
import type { RoomCampus } from "@/webAurion/utils/RoomUtils";

// Pas de session WebAurion
export class RoomSourceUnavailableError extends Error {
    constructor() {
        super("Aucune source d'occupation des salles disponible");
        this.name = "RoomSourceUnavailableError";
    }
}

// Source de l'occupation des salles d'un campus
export type RoomOccupancySource = {
    // Occupation du jour donné (heure locale)
    fetchOccupancy: (day: Date, campus: RoomCampus) => Promise<RoomOccupancy>;
};

const DEMO_EXTRA_ROOMS = ["A0_40 ISEN", "A1_12 ISEN", "A3_20 ISEN"];

// Mode démo : les salles du planning de démonstration, plus quelques salles toujours libres
const demoSource: RoomOccupancySource = {
    fetchOccupancy: async () => {
        const events = generateDemoPlanning().filter((event) => event.room);
        return {
            rooms: [
                ...new Set([...events.map((e) => e.room), ...DEMO_EXTRA_ROOMS])
            ],
            bookings: events.map((event) => ({
                room: event.room,
                start: event.start,
                end: event.end
            }))
        };
    }
};

// Source WebAurion : "Plannings des salles" du campus choisi
const aurionSource = (session: Session): RoomOccupancySource => ({
    fetchOccupancy: (day, campus) =>
        session.getRoomsApi().fetchOccupancy(campus, day)
});

export function getRoomOccupancySource(
    session: Session | null
): RoomOccupancySource {
    if (session?.isDemo()) return demoSource;
    if (session) return aurionSource(session);
    throw new RoomSourceUnavailableError();
}
