import type { PlanningEvent } from "@/webAurion/utils/types";

// Changement d'un cours entre deux lectures du planning WebAurion
export type PlanningChange =
    | { kind: "moved"; before: PlanningEvent; after: PlanningEvent }
    | { kind: "room"; before: PlanningEvent; after: PlanningEvent }
    | { kind: "cancelled"; before: PlanningEvent }
    | { kind: "added"; after: PlanningEvent };

// Nom affiché d'un cours
const label = (event: PlanningEvent) =>
    (event.title || event.subject || "Cours").trim();

// WebAurion régénère les identifiants à chaque chargement : un cours se
// reconnaît à son contenu (nom, horaires, salle)
const signature = (event: PlanningEvent) =>
    `${label(event)}|${event.start}|${event.end}|${event.room.trim()}`;

const day = (iso: string) => iso.slice(0, 10);

// Congés et jours fériés : pas des cours
const isCourse = (event: PlanningEvent) => event.className !== "CONGES";

/**
 * Changements entre deux versions d'une même semaine. Un cours qui disparaît
 * et un cours du même nom qui apparaît forment un déplacement (ou un changement
 * de salle) ; les autres sont des cours retirés ou ajoutés. Seuls les cours à
 * venir comptent : un changement passé n'appelle aucune action.
 */
export function diffPlanning(
    before: PlanningEvent[],
    after: PlanningEvent[],
    now: Date = new Date()
): PlanningChange[] {
    const oldCourses = before.filter(isCourse);
    const newCourses = after.filter(isCourse);
    const oldKeys = new Set(oldCourses.map(signature));
    const newKeys = new Set(newCourses.map(signature));
    const removed = oldCourses.filter(
        (event) => !newKeys.has(signature(event))
    );
    const added = newCourses.filter((event) => !oldKeys.has(signature(event)));

    const changes: PlanningChange[] = [];
    const unmatched = [...added];
    for (const old of removed) {
        const sameName = unmatched.filter(
            (event) => label(event) === label(old)
        );
        // De préférence le même jour (cours décalé dans la journée)
        const match =
            sameName.find((event) => day(event.start) === day(old.start)) ??
            sameName[0];
        if (match) {
            unmatched.splice(unmatched.indexOf(match), 1);
            const sameTime = match.start === old.start && match.end === old.end;
            changes.push({
                kind: sameTime ? "room" : "moved",
                before: old,
                after: match
            });
        } else {
            changes.push({ kind: "cancelled", before: old });
        }
    }
    for (const event of unmatched)
        changes.push({ kind: "added", after: event });

    // Cours à venir uniquement (l'ancien ou le nouvel horaire)
    const upcoming = (event?: PlanningEvent) =>
        !!event && new Date(event.start).getTime() > now.getTime();
    return changes
        .filter(
            (change) =>
                upcoming("before" in change ? change.before : undefined) ||
                upcoming("after" in change ? change.after : undefined)
        )
        .sort(
            (a, b) =>
                new Date(
                    "after" in a ? a.after.start : a.before.start
                ).getTime() -
                new Date(
                    "after" in b ? b.after.start : b.before.start
                ).getTime()
        );
}

// « jeu. 12 déc. » et « 10:00 », à l'heure de Paris (heure de l'école)
const dayLabel = (iso: string) =>
    new Date(iso).toLocaleDateString("fr-FR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "Europe/Paris"
    });
const timeLabel = (iso: string) =>
    new Date(iso).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Paris"
    });

// Une ligne par changement
export function describeChange(change: PlanningChange): string {
    switch (change.kind) {
        case "moved": {
            const { before, after } = change;
            const sameDay = day(before.start) === day(after.start);
            return `${label(after)} : ${dayLabel(before.start)} ${timeLabel(before.start)} → ${
                sameDay ? "" : `${dayLabel(after.start)} `
            }${timeLabel(after.start)}`;
        }
        case "room":
            return `${label(change.after)} (${dayLabel(change.after.start)} ${timeLabel(
                change.after.start
            )}) : salle ${change.before.room || "?"} → ${change.after.room || "?"}`;
        case "cancelled":
            return `${label(change.before)}, ${dayLabel(change.before.start)} ${timeLabel(
                change.before.start
            )} : retiré du planning`;
        case "added":
            return `${label(change.after)}, ${dayLabel(change.after.start)} ${timeLabel(
                change.after.start
            )}${change.after.room ? `, salle ${change.after.room}` : ""}`;
    }
}

const TITLES: Record<PlanningChange["kind"], string> = {
    moved: "Cours déplacé",
    room: "Changement de salle",
    cancelled: "Cours retiré",
    added: "Nouveau cours"
};

// Une seule notification pour tous les changements d'une lecture
export function planningChangesNotification(changes: PlanningChange[]): {
    title: string;
    body: string;
} {
    if (changes.length === 1) {
        return {
            title: TITLES[changes[0].kind],
            body: describeChange(changes[0])
        };
    }
    const lines = changes.slice(0, 2).map(describeChange);
    return {
        title: `${changes.length} changements dans ton planning`,
        body: `${lines.join("\n")}${changes.length > 2 ? "\n…" : ""}`
    };
}
