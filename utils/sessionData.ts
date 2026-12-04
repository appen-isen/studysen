import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import { useSyncStore } from "@/stores/syncStore";

export function clearAcademicData() {
    usePlanningStore.getState().clearPlanning();
    useNotesStore.getState().clearNotes();
    const sync = useSyncStore.getState();
    sync.clearAlreadySyncedPlanning();
    sync.setLastSyncDate(null);
}
