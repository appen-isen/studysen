import { usePostsStore } from "@/stores/clubsStore";
import useProfileStore from "@/stores/profileStore";
import useAbsencesStore from "@/stores/absencesStore";
import useInternationalStore from "@/stores/internationalStore";
import useCacheStore from "@/stores/cacheStore";
import useNotificationsInbox from "@/stores/notificationsInboxStore";
import { removeSecureStoreItem } from "@/stores/secureStore";
import useSessionStore from "@/stores/sessionStore";
import { useSyncStore } from "@/stores/syncStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import { unregisterDeviceForNotifications } from "@/utils/notificationConfig";
import { stopAutoSync } from "./syncService";
import Session from "@/webAurion/api/Session";
import { disableBackgroundSync } from "./backgroundSync";

// Déconnexion : supprime les données de l'utilisateur (mêmes étapes que l'ancien
// écran Profil). La redirection vers la connexion reste à la charge de l'appelant.
export function logout() {
    // Ferme aussi la session SSO de l'ISEN (« Se souvenir de moi ») : sinon
    
    const session = useSessionStore.getState().session ?? new Session();
    void session.logoutSso();
    useSessionStore.getState().clearSession();
    usePlanningStore.getState().clearPlanning();
    useSyncStore.getState().clearAlreadySyncedPlanning();
    useNotesStore.getState().clearNotes();
    usePostsStore.getState().setLastSeenPostId(null);
    // Photo et email WebAurion
    useProfileStore.getState().clearProfile();
    // Absences et indisponibilités WebAurion
    useAbsencesStore.getState().clearAbsences();
    // Brouillon de période à l'international
    useInternationalStore.getState().clearDraft();
    // Formulaires et périodes WebAurion gardés pour l'affichage immédiat
    useCacheStore.getState().clearCache();
    // Historique des notifications reçues
    useNotificationsInbox.getState().clear();
    removeSecureStoreItem("username");
    removeSecureStoreItem("password");
    unregisterDeviceForNotifications();
    stopAutoSync();
    // Plus de synchronisation quand l'app est fermée
    void disableBackgroundSync();
}
