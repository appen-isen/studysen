import type { Absence, AbsenceKind } from "@/webAurion/utils/AbsenceUtils";

// Libellé court du statut (badge)
export const ABSENCE_KIND_LABEL: Record<AbsenceKind, string> = {
    unjustified: "À justifier",
    late: "Retard",
    justified: "Justifiée",
    other: "Autre"
};

// Une absence non justifiée ou un retard peut être justifié depuis l'app
export function canJustify(absence: Absence): boolean {
    return absence.kind === "unjustified" || absence.kind === "late";
}

// "2:00" → "2 h", "1:30" → "1 h 30", "0:45" → "45 min"
export function formatDuration(duration: string): string {
    const match = duration.match(/^(\d+):(\d{2})$/);
    if (!match) return duration;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (!hours) return `${minutes} min`;
    return minutes
        ? `${hours} h ${String(minutes).padStart(2, "0")}`
        : `${hours} h`;
}

function dayOf(absence: Absence): Date | null {
    const [year, month, day] = absence.date.split("-").map(Number);
    return year && month && day ? new Date(year, month - 1, day) : null;
}

// "jeu. 3 déc." (année ajoutée si ce n'est pas l'année en cours)
export function formatAbsenceDay(absence: Absence, now = new Date()): string {
    const day = dayOf(absence);
    if (!day) return absence.dateLabel;
    return day.toLocaleDateString("fr-FR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(day.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {})
    });
}

// "17:30 – 19:30" (vide si WebAurion n'indique pas d'horaire)
export function formatTimeRange(absence: Absence): string {
    return absence.start && absence.end
        ? `${absence.start} – ${absence.end}`
        : "";
}

function at(day: Date, time: string, fallback: [number, number]): Date {
    const [hours, minutes] = time.match(/^(\d{1,2}):(\d{2})$/)
        ? time.split(":").map(Number)
        : fallback;
    const date = new Date(day);
    date.setHours(hours, minutes, 0, 0);
    return date;
}

// Période à déclarer pour justifier une absence (créneau du cours, sinon la journée)
export function absenceWindow(
    absence: Absence | null,
    now = new Date()
): { start: Date; end: Date } {
    const day = (absence && dayOf(absence)) ?? now;
    return {
        start: at(day, absence?.start ?? "", [8, 0]),
        end: at(day, absence?.end ?? "", [18, 0])
    };
}

// Délai fixé par l'administration de l'ISEN pour justifier une absence
export const JUSTIFICATION_DELAY_HOURS = 72;
// Rappels envoyés avant la fin de ce délai
export const REMINDER_HOURS_BEFORE = [48, 12] as const;

// Fin du délai de justification : 72 h après la fin du créneau manqué
export function justificationDeadline(absence: Absence): Date | null {
    if (!dayOf(absence)) return null;
    const { end } = absenceWindow(absence);
    return new Date(end.getTime() + JUSTIFICATION_DELAY_HOURS * 3600 * 1000);
}

// Rappels encore à venir pour une absence (48 h puis 12 h avant la fin du délai)
export function justificationReminders(
    absence: Absence,
    now = new Date()
): { hoursLeft: number; date: Date }[] {
    const deadline = justificationDeadline(absence);
    if (!deadline) return [];
    return REMINDER_HOURS_BEFORE.map((hoursLeft) => ({
        hoursLeft,
        date: new Date(deadline.getTime() - hoursLeft * 3600 * 1000)
    })).filter((reminder) => reminder.date.getTime() > now.getTime());
}
