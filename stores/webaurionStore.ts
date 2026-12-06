import { Note, NotesList, PlanningEvent } from "@/webAurion/utils/types";
import { create } from "zustand";
import {
    clearStateFromStorage,
    loadStateFromStorage,
    saveStateToStorage
} from "./storage";
import {
    clearNotesForSiri,
    clearPlanningWidgets,
    syncNotesToSiri,
    syncPlanningToWidgets
} from "@/utils/widgetSync";

type PlanningState = {
    planning: PlanningEvent[];
    setPlanning: (planning: PlanningEvent[]) => void;
    clearPlanning: () => void;
};

type NotesState = {
    notes: NotesList[];
    // Notes déjà vues : seules les nouvelles déclenchent une notification.
    // null tant que la première lecture n'a pas eu lieu (rien n'est notifié alors).
    knownNoteIds: string[] | null;
    setNotes: (notes: NotesList[]) => void;
    // Enregistre les notes lues et renvoie celles apparues depuis la lecture précédente
    applyNotes: (notes: NotesList[]) => Note[];
    clearNotes: () => void;
};

// Identifiant stable d'une note : épreuve (code) et date
export const noteId = (note: Note) => `${note.code}|${note.date}`;
const KNOWN_NOTES_KEY = "notesKnown";

// Planning de l'utilisateur
export const usePlanningStore = create<PlanningState>()((set) => ({
    planning: [], // Etat initial
    setPlanning: (planning) => {
        set({ planning });
        saveStateToStorage("planning", planning);
        syncPlanningToWidgets(planning);
    }, // Modifie le planning
    clearPlanning: () => {
        set({ planning: [] });
        clearStateFromStorage("planning");
        clearPlanningWidgets();
    } // Supprime le planning
}));

// Notes de l'utilisateur
export const useNotesStore = create<NotesState>()((set, get) => ({
    notes: [], // Etat initial
    knownNoteIds: null,
    setNotes: (notes) => {
        set({ notes });
        saveStateToStorage("notes", notes);
        syncNotesToSiri(notes);
    }, // Modifie les notes
    applyNotes: (notes) => {
        const { knownNoteIds, setNotes } = get();
        const all = notes.flatMap((list) => list.notes);
        const known = new Set(knownNoteIds ?? []);
        const fresh =
            knownNoteIds === null
                ? []
                : all.filter((note) => !known.has(noteId(note)));
        all.forEach((note) => known.add(noteId(note)));
        const ids = [...known];
        set({ knownNoteIds: ids });
        saveStateToStorage(KNOWN_NOTES_KEY, ids);
        setNotes(notes);
        return fresh;
    },
    clearNotes: () => {
        set({ notes: [], knownNoteIds: null });
        clearStateFromStorage("notes");
        clearStateFromStorage(KNOWN_NOTES_KEY);
        clearNotesForSiri();
    } // Supprime les notes
}));

// On charge les stores depuis le stockage
export async function initializeWebaurionStores() {
    const initialPlanningState = await loadStateFromStorage("planning");
    const initialNotesState = await loadStateFromStorage("notes");
    const knownNoteIds = await loadStateFromStorage(KNOWN_NOTES_KEY);
    if (Array.isArray(knownNoteIds)) {
        useNotesStore.setState({ knownNoteIds });
    }

    if (initialPlanningState) {
        usePlanningStore.setState({ planning: initialPlanningState });
    }

    if (initialNotesState) {
        useNotesStore.setState({ notes: initialNotesState });
        // Les utilisateurs déjà connectés ont des notes en cache : Siri
        // peut y répondre sans attendre la prochaine synchronisation.
        syncNotesToSiri(initialNotesState);
    }
}
