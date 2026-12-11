// Occupation des salles : une réservation = une salle prise sur un intervalle
export type RoomBooking = {
    room: string;
    start: string;
    end: string;
};

// Occupation d'une journée : toutes les salles connues de la source
// (même celles sans cours) et leurs réservations
export type RoomOccupancy = {
    rooms: string[];
    bookings: RoomBooking[];
};

export type FreeRoom = {
    room: string;
    // Début de la prochaine réservation ; null = libre jusqu'à la fin des données
    freeUntil: Date | null;
};

// Salle occupée sur tout ou partie du créneau ? (les bornes qui se touchent ne comptent pas)
function overlaps(booking: RoomBooking, from: number, to: number): boolean {
    return (
        new Date(booking.start).getTime() < to &&
        new Date(booking.end).getTime() > from
    );
}

// Salles entièrement libres sur [from, to[, avec l'heure de leur prochaine occupation
export function computeFreeRooms(
    occupancy: RoomOccupancy,
    from: Date,
    to: Date
): FreeRoom[] {
    const start = from.getTime();
    const end = to.getTime();
    if (!(end > start)) return [];

    const rooms = new Set(occupancy.rooms);
    occupancy.bookings.forEach((booking) => rooms.add(booking.room));

    const free: FreeRoom[] = [];
    for (const room of rooms) {
        const bookings = occupancy.bookings.filter(
            (booking) => booking.room === room
        );
        if (bookings.some((booking) => overlaps(booking, start, end))) continue;

        const next = bookings
            .map((booking) => new Date(booking.start).getTime())
            .filter((time) => time >= end)
            .sort((a, b) => a - b)[0];
        free.push({
            room,
            freeUntil: next === undefined ? null : new Date(next)
        });
    }

    return free.sort((a, b) =>
        a.room.localeCompare(b.room, "fr", { numeric: true })
    );
}

// Créneau « maintenant » : de l'instant présent à dans une heure
export function currentSlot(now: Date = new Date()): { from: Date; to: Date } {
    return { from: now, to: new Date(now.getTime() + 60 * 60 * 1000) };
}
