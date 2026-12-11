import { computeFreeRooms, type RoomOccupancy } from "@/utils/freeRooms";

const at = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00+01:00`);
const booking = (room: string, start: string, end: string) => ({
    room,
    start: at(start).toISOString(),
    end: at(end).toISOString()
});

const occupancy: RoomOccupancy = {
    rooms: ["B204", "A101", "C3"],
    bookings: [
        booking("B204", "09:00", "11:00"),
        booking("A101", "12:00", "14:00"),
        booking("A101", "08:00", "09:00")
    ]
};

describe("salles libres", () => {
    it("exclut une salle occupée sur tout ou partie du créneau", () => {
        const free = computeFreeRooms(occupancy, at("10:00"), at("12:00"));
        expect(free.map((r) => r.room)).toEqual(["A101", "C3"]);
        // Chevauchement partiel en fin de créneau
        expect(
            computeFreeRooms(occupancy, at("11:30"), at("12:30")).map(
                (r) => r.room
            )
        ).toEqual(["B204", "C3"]);
    });

    it("accepte les réservations qui touchent seulement les bornes", () => {
        const free = computeFreeRooms(occupancy, at("11:00"), at("12:00"));
        expect(free.map((r) => r.room)).toEqual(["A101", "B204", "C3"]);
    });

    it("indique jusqu'à quand la salle est libre", () => {
        const free = computeFreeRooms(occupancy, at("10:00"), at("11:00"));
        const byRoom = Object.fromEntries(free.map((r) => [r.room, r]));
        expect(byRoom.A101.freeUntil).toEqual(at("12:00"));
        expect(byRoom.C3.freeUntil).toBeNull();
    });

    it("renvoie une liste vide pour un créneau invalide ou sans salle", () => {
        expect(computeFreeRooms(occupancy, at("11:00"), at("10:00"))).toEqual(
            []
        );
        expect(
            computeFreeRooms(
                { rooms: [], bookings: [] },
                at("10:00"),
                at("11:00")
            )
        ).toEqual([]);
    });
});
