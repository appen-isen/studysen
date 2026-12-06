import { Platform } from "react-native";
import { NotesList, PlanningEvent } from "@/webAurion/utils/types";
import { getSubjectColor } from "./colors";
import { getRelativeDayLabel } from "./date";
import { calculateAverage, getLatestNotes, getSubjectName } from "./notes";
import {
    getNextUpcomingEvent,
    getPlanningEventLabel,
    getTodayEvents,
    truncateString
} from "./planning";
import WidgetDataBridge from "@/modules/widget-data-bridge/src";

// Nombre maximum d'événements du jour transmis au widget (au-delà, l'écran est trop petit)
const MAX_TODAY_EVENTS = 4;
const MAX_TITLE_LENGTH = 40;

// Représentation compacte d'un événement, dénuée de tout ce qui n'est pas
// affiché par les widgets (pas de champs "instructors", "learners", etc.)
export type WidgetPlanningEvent = {
    id: string;
    title: string;
    room: string;
    start: string;
    end: string;
    color: string;
    // "Aujourd'hui" / "Demain" / nom du jour / date, lève l'ambiguïté sur le
    // widget "prochain cours", qui peut afficher un événement d'un autre jour.
    dayLabel: string;
};

// Snapshot envoyé aux widgets natifs (iOS: via App Group, Android: via requestWidgetUpdate)
export type WidgetPlanningSnapshot = {
    generatedAt: string;
    todayEvents: WidgetPlanningEvent[];
    nextEvent: WidgetPlanningEvent | null;
};

export const EMPTY_WIDGET_SNAPSHOT: WidgetPlanningSnapshot = {
    generatedAt: new Date(0).toISOString(),
    todayEvents: [],
    nextEvent: null
};

function toWidgetEvent(event: PlanningEvent): WidgetPlanningEvent {
    return {
        id: event.id,
        title: truncateString(getPlanningEventLabel(event), MAX_TITLE_LENGTH),
        room: event.room || "",
        start: new Date(event.start).toISOString(),
        end: new Date(event.end).toISOString(),
        color: getSubjectColor(event.subject),
        dayLabel: getRelativeDayLabel(new Date(event.start))
    };
}

// Construit le snapshot à partir du planning complet en cache
export function buildWidgetSnapshot(
    planning: PlanningEvent[]
): WidgetPlanningSnapshot {
    const nextEvent = getNextUpcomingEvent(planning);
    return {
        generatedAt: new Date().toISOString(),
        todayEvents: getTodayEvents(planning)
            .slice(0, MAX_TODAY_EVENTS)
            .map(toWidgetEvent),
        nextEvent: nextEvent ? toWidgetEvent(nextEvent) : null
    };
}

// À appeler après chaque synchronisation réussie du planning
export async function syncPlanningToWidgets(
    planning: PlanningEvent[]
): Promise<void> {
    const snapshot = buildWidgetSnapshot(planning);
    try {
        if (Platform.OS === "ios") {
            WidgetDataBridge?.setPlanningSnapshot(JSON.stringify(snapshot));
        } else if (Platform.OS === "android") {
            const { requestAndroidWidgetsUpdate } = await import(
                "@/widgets/android/renderWidgets"
            );
            await requestAndroidWidgetsUpdate(snapshot);
        }
    } catch (error) {
        console.error("Failed to sync planning to widgets:", error);
    }
}

// À appeler à la déconnexion
export async function clearPlanningWidgets(): Promise<void> {
    try {
        if (Platform.OS === "ios") {
            WidgetDataBridge?.clearPlanningSnapshot();
        } else if (Platform.OS === "android") {
            const { requestAndroidWidgetsUpdate } = await import(
                "@/widgets/android/renderWidgets"
            );
            await requestAndroidWidgetsUpdate(EMPTY_WIDGET_SNAPSHOT);
        }
    } catch (error) {
        console.error("Failed to clear planning widgets:", error);
    }
}

// Notes pour Siri (iOS uniquement)
//
// Lu par l'extension App Intents (targets/siri/StudysenIntents.swift) pour
// répondre à « Quelles sont mes notes ? » sans lancer l'app.

const MAX_SIRI_NOTES = 5;

export type SiriNote = {
    subject: string;
    note: string;
    date: string;
};

export type SiriNotesSnapshot = {
    generatedAt: string;
    average: string;
    latest: SiriNote[];
};

export function buildNotesSnapshot(notes: NotesList[]): SiriNotesSnapshot {
    return {
        generatedAt: new Date().toISOString(),
        average: calculateAverage(notes),
        latest: getLatestNotes(notes, MAX_SIRI_NOTES).map((note) => ({
            subject: truncateString(
                getSubjectName(note.subject),
                MAX_TITLE_LENGTH
            ),
            note: note.note,
            date: note.date
        }))
    };
}

// À appeler après chaque synchronisation réussie des notes
export function syncNotesToSiri(notes: NotesList[]): void {
    if (Platform.OS !== "ios") return;
    try {
        WidgetDataBridge?.setNotesSnapshot(
            JSON.stringify(buildNotesSnapshot(notes))
        );
    } catch (error) {
        console.error("Failed to sync notes to Siri:", error);
    }
}

// À appeler à la déconnexion
export function clearNotesForSiri(): void {
    if (Platform.OS !== "ios") return;
    try {
        WidgetDataBridge?.clearNotesSnapshot();
    } catch (error) {
        console.error("Failed to clear Siri notes:", error);
    }
}
