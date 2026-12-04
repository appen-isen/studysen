import { PlanningEvent } from "../webAurion/utils/types";

export type RoomAvailability = {
    name: string;
    occupiedUntil: Date | null;
    nextCourse: Date | null;
};

// A personal timetable can prove a reservation, never the absence of one.
export function getRoomAvailability(
    events: PlanningEvent[],
    at: Date
): RoomAvailability[] {
    const rooms = new Map<string, { start: number; end: number }[]>();
    for (const event of events) {
        if (event.className === "CONGES") continue;
        const name = event.room.trim().replace(/\s+/g, " ");
        const start = new Date(event.start).getTime();
        const end = new Date(event.end).getTime();
        if (
            !name ||
            name === "?" ||
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            end <= start
        )
            continue;
        const slots = rooms.get(name) ?? [];
        slots.push({ start, end });
        rooms.set(name, slots);
    }
    const now = at.getTime();
    return Array.from(rooms, ([name, slots]) => {
        slots.sort((a, b) => a.start - b.start);
        let occupiedUntil: number | null = null;
        for (const slot of slots) {
            if (slot.start <= now && slot.end > now)
                occupiedUntil = Math.max(occupiedUntil ?? 0, slot.end);
            // Include overlapping and adjacent reservations in the occupied interval.
            if (
                occupiedUntil !== null &&
                slot.start <= occupiedUntil &&
                slot.end > occupiedUntil
            )
                occupiedUntil = slot.end;
        }
        const next = slots.find((slot) => slot.start > (occupiedUntil ?? now));
        return {
            name,
            occupiedUntil:
                occupiedUntil === null ? null : new Date(occupiedUntil),
            nextCourse: next ? new Date(next.start) : null
        };
    }).sort(
        (a, b) =>
            Number(!!b.occupiedUntil) - Number(!!a.occupiedUntil) ||
            a.name.localeCompare(b.name, "fr", { numeric: true })
    );
}
