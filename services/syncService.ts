import { getSecureStoreItem } from "@/stores/secureStore";
import useSessionStore from "@/stores/sessionStore";
import useSettingsStore, { campusToId } from "@/stores/settingsStore";
import { useSyncStore } from "@/stores/syncStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import { usePostsStore } from "@/stores/clubsStore";
import useProfileStore from "@/stores/profileStore";
import useAbsencesStore from "@/stores/absencesStore";
import {
    sendUnknownNotesTelemetry,
    sendUnknownPlanningSubjectsTelemetry
} from "@/utils/colors";
import {
    cancelCourseNotifications,
    getNotificationPermission,
    notifyNewAbsence,
    notifyNewNotes,
    notifyPlanningChanges,
    syncAbsenceReminders,
    syncSeasonalGreetings,
    scheduleCourseNotification
} from "@/utils/notificationConfig";
import { mergePlanning, planningWeeksToSync } from "@/utils/planning";
import { diffPlanning } from "@/utils/planningChanges";
import {
    currentSchoolYear,
    profileFromRegistrations,
    promotionChoices
} from "@/utils/studentProfile";
import { API_BASE_URL } from "@/utils/config";
import Session from "@/webAurion/api/Session";
import { pendingJustificationIds } from "@/utils/absences";
import { getScheduleDates } from "@/webAurion/utils/PlanningUtils";
import { PlanningEvent } from "@/webAurion/utils/types";
import { fetch } from "expo/fetch";

const SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
// Une semaine lue il y a moins longtemps n'est pas relue (navigation rapide
// entre semaines) ; au-delà, elle est relue pour voir les changements de
// WebAurion (horaire déplacé, salle, cours ajouté ou retiré)
const PLANNING_FRESH_MS = 4 * 60 * 1000;
// Semaine suivante (fenêtre glissante du week-end) : relue moins souvent
const NEXT_WEEK_FRESH_MS = 30 * 60 * 1000;
// Dernière lecture de chaque semaine (décalage → horodatage), en mémoire
const weekFetchedAt = new Map<number, number>();
const RETRY_DELAY_MS = 5 * 1000; // 5 secondes pour réessayer après une erreur
let syncIntervalId: ReturnType<typeof setInterval> | null = null;
let retryTimeoutId: ReturnType<typeof setTimeout> | null = null;
let isSyncInProgress = false;

// Plannifie une nouvelle tentative de synchronisation si on est en erreur
function scheduleRetryIfNeeded(weekOffset: number) {
    const { syncStatus } = useSyncStore.getState();
    // Seulement si on est en erreur
    if (syncStatus !== "error") return;
    // Si un retry est déjà programmé, on ne fait rien
    if (retryTimeoutId) return;
    retryTimeoutId = setTimeout(() => {
        retryTimeoutId = null;
        syncData(weekOffset);
    }, RETRY_DELAY_MS);
}

// Annule un retry programmé
function clearPendingRetry() {
    if (retryTimeoutId) {
        clearTimeout(retryTimeoutId);
        retryTimeoutId = null;
    }
}

// Permet de synchroniser l'agenda et les notes depuis WebAurion
export async function syncData(
    weekOffset: number = 0,
    forceRelogin: boolean = false
) {
    if (isSyncInProgress) return;
    isSyncInProgress = true;
    console.log("Début de la synchronisation");
    try {
        const { session } = useSessionStore.getState();
        const { setSyncStatus, syncStatus } = useSyncStore.getState();

        // Ne pas écraser le badge d'erreur si on est en retry après erreur
        if (syncStatus !== "error") {
            setSyncStatus("syncing");
        }

        // Si pas de session, on tente une connexion automatique
        if (!session || forceRelogin) {
            const login = await autoLogin();
            if (login === "refused") {
                // Identifiants refusés par l'ISEN : pas de nouvelle tentative automatique,
                // des échecs répétés peuvent bloquer temporairement le compte
                setSyncStatus("error");
                stopAutoSync();
                return;
            }
            if (login === "failed") {
                setSyncStatus("error");
                scheduleRetryIfNeeded(weekOffset);
                return;
            }
        }

        // Planning d'abord : c'est ce que l'accueil affiche
        const currentWeekPlanning = await updatePlanning(weekOffset);
        // Fenêtre glissante : la semaine suivante le vendredi et le samedi
        if (weekOffset === 0) await updateUpcomingWeeks();

        // Puis les notes
        await updateNotes();

        // Photo et civilité du profil (au plus une fois par jour)
        await updateProfileIfStale();

        // Nouvelles absences (au plus toutes les 30 minutes) : notification si besoin
        await updateAbsences();

        // Mise à jour des posts (vérifier s'il y a de nouveaux posts)
        checkForNewPosts();

        if (currentWeekPlanning) {
            await refreshCourseNotifications(currentWeekPlanning);
        }

        // Vœux de fin d'année (programmés une fois, sans doublon)
        await syncSeasonalGreetings();
    } finally {
        isSyncInProgress = false;
    }
}

// Sérialise les changements de rappels entre les réglages et la synchronisation.
let courseNotificationUpdate = Promise.resolve();

export function refreshCourseNotifications(
    planning = usePlanningStore.getState().planning,
    cancelWhenDisabled = false
): Promise<void> {
    courseNotificationUpdate = courseNotificationUpdate
        .then(async () => {
            if (!useSettingsStore.getState().settings.notificationsEnabled) {
                if (cancelWhenDisabled) await cancelCourseNotifications();
                return;
            }
            if ((await getNotificationPermission()) !== "granted") return;

            await cancelCourseNotifications();
            for (const event of planning) {
                if (event.className === "CONGES") continue;
                await scheduleCourseNotification(
                    event.title || event.subject,
                    event.room,
                    new Date(event.start)
                );
            }
        })
        .catch((error) => {
            console.error(
                "Impossible de mettre à jour les rappels de cours",
                error
            );
        });

    return courseNotificationUpdate;
}

// Absences : la page coûte trois requêtes, on la relit au plus toutes les 30 minutes
const ABSENCES_REFRESH_MS = 30 * 60 * 1000;

// Relit les absences et la dernière indisponibilité ; notifie les absences nouvelles.
// force : relecture immédiate (ouverture de la page, tirer pour rafraîchir).
// Renvoie false si WebAurion n'a pas pu être lu.
export async function updateAbsences(force = false): Promise<boolean> {
    const { session } = useSessionStore.getState();
    if (!session) return false;
    const { lastFetched } = useAbsencesStore.getState();
    if (
        !force &&
        lastFetched &&
        Date.now() - lastFetched < ABSENCES_REFRESH_MS
    ) {
        return true;
    }
    try {
        // Relecture demandée par l'utilisateur : passe devant la synchro de fond
        const { report, unavailabilities } =
            await session.fetchAbsencesOverview({
                urgent: force
            });
        const store = useAbsencesStore.getState();
        const fresh = store.applyReport(report);
        if (unavailabilities !== undefined)
            store.setUnavailabilities(unavailabilities);
        // Une absence déjà justifiée, ou couverte par une indisponibilité
        // déclarée à l'avance, n'appelle aucune action
        const { submittedIds } = useAbsencesStore.getState();
        const pending = pendingJustificationIds({
            absences: report.absences,
            unavailabilities: unavailabilities ?? store.unavailabilities,
            submittedIds
        });
        for (const absence of fresh) {
            if (absence.kind !== "justified" && !pending.has(absence.id)) {
                await notifyNewAbsence(absence);
            }
        }
        await refreshAbsenceReminders();
        return true;
    } catch (error) {
        // Secondaire : n'interrompt pas la synchronisation
        console.warn("Failed to update absences:", error);
        return false;
    }
}

// Rappels de justification à partir des absences connues (après une synchro,
// un envoi de justificatif ou un changement de réglage)
export function refreshAbsenceReminders(): Promise<void> {
    const { report, unavailabilities, submittedIds } =
        useAbsencesStore.getState();
    const absences = report?.absences ?? [];
    // Pas de rappel pour une absence déjà justifiée (app ou WebAurion)
    return syncAbsenceReminders(
        absences,
        pendingJustificationIds({ absences, unavailabilities, submittedIds })
    );
}

// Photo et civilité WebAurion : rafraîchies au plus une fois par jour (pages lourdes)
const PROFILE_REFRESH_MS = 24 * 60 * 60 * 1000;

export async function updateProfileIfStale() {
    const { session } = useSessionStore.getState();
    if (!session) return;
    const {
        photo,
        promo,
        schoolYear,
        registrationGroups,
        promoChoices,
        gender,
        updatedAt
    } = useProfileStore.getState();
    // Civilité jamais cherchée (profil lu avant son ajout), promo d'une année
    // scolaire passée (ex. FISA4 en 2025-2026) ou promo calculée par une version
    // sans les groupes d'inscription (règle d'année corrigée) : relecture immédiate
    if (
        photo &&
        promo !== undefined &&
        registrationGroups !== undefined &&
        // Liste des promos à proposer jamais lue (version précédente) : relecture
        promoChoices !== undefined &&
        gender !== undefined &&
        (!schoolYear || schoolYear === currentSchoolYear()) &&
        updatedAt &&
        Date.now() - updatedAt < PROFILE_REFRESH_MS
    ) {
        return;
    }
    // Photo, civilité et promo sont lues indépendamment : l'échec d'une page ne
    // doit ni faire perdre les autres informations, ni figer une ancienne promo
    const info = await session.fetchPersonalInfo().catch((error) => {
        console.warn("Failed to update personal info:", error);
        return null;
    });
    // Promo et campus officiels : les inscriptions PROMOTION de l'année.
    // Plusieurs promotions (scolaire + apprentissage) : le planning, puis les
    // notes, départagent. La page peut être absente selon le compte.
    const registrations = await session.fetchRegistrations().catch((error) => {
        console.warn("Failed to update registrations:", error);
        return null;
    });
    if (!info && !registrations) return;
    const promoProfile = registrations
        ? profileFromRegistrations(
              registrations,
              usePlanningStore.getState().planning,
              useNotesStore.getState().notes
          )
        : null;
    useProfileStore.getState().setProfile({
        ...info,
        ...(registrations && {
            // "" marque « cherché mais rien trouvé » pour ne pas
            // re-scraper la page à chaque synchronisation
            promo: promoProfile?.promo ?? "",
            campus: promoProfile?.campus,
            // Rien trouvé : l'année en cours évite une relecture à chaque synchro
            schoolYear: promoProfile?.schoolYear ?? currentSchoolYear(),
            // Pour le diagnostic des signalements : « A2N 2026-2027 · PROMOTION »
            registrationGroups: registrations.map(({ group, type }) =>
                type ? `${group} · ${type}` : group
            ),
            // Plusieurs promotions cette année : l'étudiant choisit la sienne
            promoChoices: promotionChoices(registrations)
        })
    });
}

// Session expirée côté WebAurion (au bout d'un moment d'inactivité) : la session
// se rouvre seule, puis rejoue la requête. D'abord par la session SSO de l'ISEN
// (« Se souvenir de moi », sans mot de passe) ; le mot de passe enregistré ne
// sert qu'en dernier recours, quand la session SSO a elle aussi expiré.
// Identifiants refusés : plus aucune tentative (des échecs répétés peuvent
// bloquer temporairement le compte ISEN).
export function enableAutoRelogin(session: Session) {
    let refused = false;
    session.setReauthenticator(async () => {
        if (await session.resumeSso()) return true;
        if (refused) return false;
        const [username, password] = await Promise.all([
            getSecureStoreItem("username"),
            getSecureStoreItem("password")
        ]);
        if (!username || !password) return false;
        const ok = await session.login(username, password);
        if (!ok) refused = true;
        return ok;
    });
}

// Tente une connexion automatique avec les identifiants stockés.
// "refused" : l'ISEN refuse les identifiants ; "failed" : réseau ou page inattendue.
export async function autoLogin(): Promise<"success" | "refused" | "failed"> {
    const { setSession } = useSessionStore.getState();
    const { setSettings } = useSettingsStore.getState();
    //On récupère les identifiants stockés dans le secure store
    const storedUsername = await getSecureStoreItem("username");
    const storedPassword = await getSecureStoreItem("password");
    if (!storedUsername || !storedPassword) return "failed";

    const session = new Session();
    // Session SSO de l'ISEN encore valide : pas besoin du mot de passe
    if (await session.resumeSso()) {
        enableAutoRelogin(session);
        setSession(session);
        setSettings("username", session.getUsername());
        return "success";
    }
    try {
        // Identifiants refusés : pas de session (sinon la synchro échoue en boucle)
        if (!(await session.login(storedUsername, storedPassword))) {
            console.warn("Automatic login refused by ISEN");
            return "refused";
        }
        // Reconnexion automatique quand la session expire
        enableAutoRelogin(session);
        //On sauvegarde la session dans le store
        setSession(session);
        //On sauvegarde le nom d'utilisateur dans les paramètres
        setSettings("username", session.getUsername());
        return "success";
    } catch (err) {
        //Erreur de connexion (on est probablement hors ligne)
        console.log("Offline mode enabled!");
        console.error(err);
        return "failed";
    }
}

// Met à jour les notes depuis WebAurion
async function updateNotes() {
    const { session } = useSessionStore.getState();
    if (!session) return;
    try {
        const fetchedNotes = await session.getNotesApi().fetchNotes();
        if (fetchedNotes) {
            // On met à jour les notes dans le store, et on envoie la télémétrie pour les notes inconnues
            const fresh = useNotesStore.getState().applyNotes(fetchedNotes);
            sendUnknownNotesTelemetry(fetchedNotes);
            await notifyNewNotes(fresh);
        }
    } catch (error) {
        console.error("Failed to update notes:", error);
    }
}

// Met à jour le planning depuis WebAurion
export async function updatePlanning(
    weekOffset: number,
    {
        maxAge = PLANNING_FRESH_MS,
        quiet = false
    }: {
        maxAge?: number;
        // Lecture d'appoint (semaine suivante) : un échec ne change pas le
        // badge de synchronisation et ne relance rien
        quiet?: boolean;
    } = {}
): Promise<PlanningEvent[] | null> {
    const { session } = useSessionStore.getState();
    const {
        setSyncStatus,
        setLastSyncDate,
        syncStatus,
        alreadySyncedPlanning,
        setAlreadySyncedPlanning
    } = useSyncStore.getState();
    const { planning, setPlanning } = usePlanningStore.getState();

    // Ne pas écraser le badge d'erreur si on est en retry après erreur
    if (syncStatus !== "error") {
        setSyncStatus("syncing");
    }

    if (!session) {
        setSyncStatus("error");
        return null;
    }

    // Calcul de la plage de dates pour la semaine
    const { startTimestamp, endTimestamp } = getScheduleDates(weekOffset);
    // On vérifie si les événements sont déjà synchronisés avec Internet
    const isWeekInSyncedPlanning = alreadySyncedPlanning.some(
        (event) =>
            new Date(event.start).getTime() >= startTimestamp &&
            new Date(event.end).getTime() <= endTimestamp
    );
    const fetchedAt = weekFetchedAt.get(weekOffset);
    const isFresh = fetchedAt !== undefined && Date.now() - fetchedAt < maxAge;
    if (isWeekInSyncedPlanning && isFresh) {
        console.log("Semaine déjà synchronisée, pas de nouvelle requête");
        setSyncStatus("success");
        return [...planning];
    }
    try {
        const currentWeekPlanning = await session
            .getPlanningApi()
            .fetchPlanning(weekOffset);
        weekFetchedAt.set(weekOffset, Date.now());
        // Changements depuis la dernière version connue de la semaine
        // (rien à la première lecture : aucune version de référence)
        const previousWeek = planning.filter((event) => {
            const start = new Date(event.start).getTime();
            return start >= startTimestamp && start <= endTimestamp;
        });
        // Semaine vide alors qu'elle avait des cours : réponse douteuse,
        // mergePlanning garde l'ancienne version, on ne notifie rien
        const changes =
            previousWeek.length > 0 && currentWeekPlanning.length > 0
                ? diffPlanning(previousWeek, currentWeekPlanning)
                : [];
        const updatedPlanning = mergePlanning(planning, currentWeekPlanning);
        setPlanning(updatedPlanning);
        if (changes.length > 0) {
            console.log(
                `Planning modifié sur WebAurion : ${changes.length} changement(s)`
            );
            await notifyPlanningChanges(changes);
        }
        setAlreadySyncedPlanning(
            // On met à jour le planning synchronisé (pour éviter de re-télécharger les mêmes semaines)
            mergePlanning(alreadySyncedPlanning, currentWeekPlanning)
        );
        sendUnknownPlanningSubjectsTelemetry(updatedPlanning);
        // Synchronisation réussie
        setSyncStatus("success");
        setLastSyncDate(new Date());
        console.log("Synchronisation réussie");
        clearPendingRetry();
        return currentWeekPlanning;
    } catch (error) {
        console.error("Failed to update planning:", error);
    }
    if (quiet) return null;
    setSyncStatus("error");
    scheduleRetryIfNeeded(weekOffset);
    return null;
}

// Vérifie s'il y a de nouveaux posts disponibles
async function checkForNewPosts() {
    try {
        // Dernier post du campus (la route /posts/last/id n'existe plus côté serveur : 404)
        const response = await fetch(
            `${API_BASE_URL}/posts/last?offset=0&campus=${campusToId(
                useSettingsStore.getState().settings.campus
            )}`
        );
        if (!response.ok) {
            console.warn("Failed to fetch latest post", response.status);
            return;
        }

        const data = await response.json();
        const latestPostId = data.id;

        const { lastSeenPostId, setLastSeenPostId, setHasNewPost } =
            usePostsStore.getState();

        // Si c'est la première fois ou si on a un nouveau post
        if (lastSeenPostId === null || latestPostId > lastSeenPostId) {
            setHasNewPost(true);
            setLastSeenPostId(latestPostId);
        }
    } catch (error) {
        console.error("Failed to check for new posts:", error);
    }
}

// Démarre la synchronisation périodique
// sessionReady : la session vient d'être ouverte (écran de connexion), inutile de
// se reconnecter une seconde fois avant la première synchro.
export function startAutoSync({ sessionReady = false } = {}) {
    if (syncIntervalId) return;
    // Première synchro immédiate
    useSyncStore.getState().clearAlreadySyncedPlanning();
    syncData(0, !sessionReady);
    syncIntervalId = setInterval(() => {
        syncData();
    }, SYNC_INTERVAL_MS);
}

// Semaines au-delà de la semaine en cours dans la fenêtre glissante des
// 7 prochains jours (changements de planning du lundi qui vient)
async function updateUpcomingWeeks() {
    for (const offset of planningWeeksToSync().slice(1)) {
        await updatePlanning(offset, {
            maxAge: NEXT_WEEK_FRESH_MS,
            quiet: true
        });
    }
}

// Synchronisation lancée par le système quand l'app est fermée (tâche de fond) :
// semaine en cours (changements de planning) et notes, avec leurs
// notifications. Courte : iOS n'accorde que quelques dizaines de secondes.
// Renvoie false si WebAurion n'a pas pu être lu.
export async function syncInBackground(): Promise<boolean> {
    if (isSyncInProgress) return true;
    isSyncInProgress = true;
    try {
        if (!useSessionStore.getState().session) {
            if ((await autoLogin()) !== "success") return false;
        }
        const planning = await updatePlanning(0);
        await updateUpcomingWeeks();
        await updateNotes();
        if (planning) await refreshCourseNotifications(planning);
        return planning !== null;
    } finally {
        isSyncInProgress = false;
    }
}

// Arrête la synchronisation périodique et les retries
export function stopAutoSync() {
    if (syncIntervalId) {
        clearInterval(syncIntervalId);
        syncIntervalId = null;
    }
    clearPendingRetry();
}
