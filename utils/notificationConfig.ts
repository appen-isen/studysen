import useSettingsStore from "@/stores/settingsStore";
import type * as NotificationsTypes from "expo-notifications";
import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import { API_BASE_URL } from "@/utils/config";
import Constants from "expo-constants";
import { fetch } from "expo/fetch";
import type { Absence } from "@/webAurion/utils/AbsenceUtils";
import { canJustify, justificationReminders } from "@/utils/absences";
import { GREETING_PREFIX, upcomingGreetings } from "@/utils/season";
import { getFirstNameFromName } from "@/utils/account";
import { getSubjectName } from "@/utils/notes";
import type { Note } from "@/webAurion/utils/types";
import {
    planningChangesNotification,
    type PlanningChange
} from "@/utils/planningChanges";

const Notifications: typeof NotificationsTypes | null =
    Platform.OS === "web" || isRunningInExpoGo()
        ? null
        : require("expo-notifications");

Notifications?.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true
    })
});

export const getNotificationPermission = async () => {
    if (!Notifications) return "unsupported";

    const permission = await Notifications.getPermissionsAsync();
    if (permission.granted) return "granted";
    return permission.canAskAgain ? "requestable" : "blocked";
};

export const requestPermissions = async (): Promise<boolean> => {
    const permission = await getNotificationPermission();
    if (permission === "granted") return true;
    if (permission !== "requestable" || !Notifications) return false;

    const result = await Notifications.requestPermissionsAsync();
    return result.granted;
};

export const sendTestNotification = async () => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    try {
        if ((await getNotificationPermission()) !== "granted") return;

        // Configure notification channel for Android
        await Notifications.setNotificationChannelAsync("default", {
            name: "Studysen",
            description: "Notifications pour Studysen",
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: "#FF231F7C",
            enableLights: true,
            enableVibrate: true,
            sound: "default"
        });

        // Send a local notification
        await Notifications.scheduleNotificationAsync({
            content: {
                title: "Studysen",
                body: "Notification local de test",
                sound: "default",
                priority: "max"
            },
            trigger: null
        });

        // Send a push notification through the backend
        const deviceId = await registerForPushNotificationsAsync();
        if (deviceId) {
            // Send notification through backend
            await fetch(`${API_BASE_URL}/notifications/send-notifications`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    device_id: deviceId,
                    title: "Studysen",
                    message: "Notification backend de test",
                    date: new Date()
                })
            });
        }
    } catch (error) {
        console.error("Error sending test notification:", error);
    }
};

// Préfixe des rappels de justification (identifiants des notifications programmées)
export const ABSENCE_REMINDER_PREFIX = "absence-reminder-";

// Annule les rappels de cours (locaux et backend) ; les rappels de justification restent
export const cancelCourseNotifications = async () => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    try {
        const scheduled =
            await Notifications.getAllScheduledNotificationsAsync();
        await Promise.all(
            scheduled
                // Rappels de justification et vœux de fêtes restent programmés
                .filter(
                    (request) =>
                        !request.identifier.startsWith(
                            ABSENCE_REMINDER_PREFIX
                        ) && !request.identifier.startsWith(GREETING_PREFIX)
                )
                .map((request) =>
                    Notifications.cancelScheduledNotificationAsync(
                        request.identifier
                    )
                )
        );
        // Suppression des notifications planifiées sur le backend
        const token = await registerForPushNotificationsAsync();
        if (token) {
            await deleteNotifications(token);
        }
    } catch (error) {
        console.error(
            "Erreur lors de l'annulation des notifications planifiées:",
            error
        );
    }
};

export const registerForPushNotificationsAsync = async () => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    const { settings, setSettings } = useSettingsStore.getState();
    // Si le deviceId est déjà enregistré, on le retourne
    if (settings.deviceId) {
        return settings.deviceId;
    }

    try {
        if ((await getNotificationPermission()) !== "granted") return;

        const projectId =
            Constants?.expoConfig?.extra?.eas?.projectId ??
            Constants?.easConfig?.projectId;
        if (!projectId) {
            return;
        }
        const tokenData = await Notifications.getExpoPushTokenAsync({
            projectId
        });

        const token = tokenData.data;

        setSettings("deviceId", token);
        return token;
    } catch (error) {
        console.error("Error registering for push notifications:", error);
    }
};

export const scheduleCourseNotification = async (
    courseName: string,
    courseRoom: string,
    courseTime: Date
) => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    const { settings } = useSettingsStore.getState();
    if (!settings.notificationsEnabled) return;

    // Date de notification
    const notificationTime = new Date(
        courseTime.getTime() -
            getDelayInMilliseconds(settings.notificationsDelay)
    );
    if (notificationTime.getTime() <= Date.now()) return;

    const notifMessage = `Votre cours de ${courseName}${
        courseRoom ? " en " + courseRoom : ""
    } commence dans ${settings.notificationsDelay}.`;
    try {
        // On plannifie la notification locale
        await scheduleLocalNotification(
            "Rappel de cours",
            notifMessage,
            notificationTime
        );
        console.log(
            `Notification planifiée pour ${courseName} à ${notificationTime}`
        );
    } catch (error) {
        console.error(
            "Erreur lors de la planification de la notification:",
            error
        );
    }
};

// Plannification de la notification locale
export const scheduleLocalNotification = async (
    title: string,
    body: string,
    date: Date
) => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: title,
                body: body
            },
            trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: date
            }
        });
    } catch (error) {
        throw error;
    }
};

export const deleteNotifications = async (device_id: string) => {
    try {
        const res = await fetch(
            `${API_BASE_URL}/notifications/delete-notifications/${device_id}`,
            { method: "DELETE" }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (error) {
        console.error(
            "Erreur lors de la suppression de la notification depuis le backend:",
            error
        );
    }
};

export const registerDeviceForNotifications = async (campus_id: number) => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    const token = await registerForPushNotificationsAsync();
    if (token) {
        try {
            const res = await fetch(
                `${API_BASE_URL}/notifications/add-device`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ device_id: token, campus_id })
                }
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            console.log("Appareil enregistré pour les notifications");
        } catch (error) {
            console.error(
                "Erreur lors de l'enregistrement de l'appareil pour les notifications:",
                error
            );
        }
    }
};

export const unregisterDeviceForNotifications = async () => {
    //Notifications non supportées ici (web ou Expo Go)
    if (!Notifications) {
        return;
    }
    const token = await registerForPushNotificationsAsync();
    if (token) {
        try {
            const res = await fetch(
                `${API_BASE_URL}/notifications/delete-device/${token}`,
                { method: "DELETE" }
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            console.log("Appareil désenregistré pour les notifications");
        } catch (error) {
            console.error(
                "Erreur lors du désenregistrement de l'appareil pour les notifications:",
                error
            );
        }
    }
};

const getDelayInMilliseconds = (delay: string): number => {
    switch (delay) {
        case "5min":
            return 5 * 60 * 1000;
        case "15min":
            return 15 * 60 * 1000;
        case "30min":
            return 30 * 60 * 1000;
        case "1h":
            return 60 * 60 * 1000;
        default:
            return 15 * 60 * 1000;
    }
};

// Adresse ouverte au toucher d'une notification (voir useNotificationRouting)
export const NOTIFICATION_URL_KEY = "url";

// « 3 déc. » : date courte d'une absence (aaaa-mm-jj)
function shortDate(isoDate: string): string {
    const [year, month, day] = isoDate.split("-").map(Number);
    if (!year || !month || !day) return "";
    return new Date(year, month - 1, day).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short"
    });
}

// Nouvelle absence relevée par l'ISEN : le toucher ouvre le formulaire de justification prérempli
export const notifyNewAbsence = async (absence: Absence) => {
    if (!Notifications) return;
    if (!useSettingsStore.getState().settings.absenceNotifications) return;
    if ((await getNotificationPermission()) !== "granted") return;

    const what = absence.course || absence.discipline || "un cours";
    const when = [
        shortDate(absence.date),
        absence.start && `à ${absence.start}`
    ]
        .filter(Boolean)
        .join(" ");
    const title =
        absence.kind === "late" ? "Retard enregistré" : "Absence enregistrée";
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title,
                body: `${what}${when ? `, ${when}` : ""}. Touchez pour la justifier.`,
                data: {
                    [NOTIFICATION_URL_KEY]: `/justify?absence=${encodeURIComponent(absence.id)}`
                }
            },
            trigger: null
        });
    } catch (error) {
        console.error("Impossible d'afficher la notification d'absence", error);
    }
};

// Contenu de la notification des nouvelles notes : la matière, sans la note
// (la notification peut s'afficher sur l'écran verrouillé)
export function newNotesNotification(notes: Note[]): {
    title: string;
    body: string;
} {
    const subjects = [
        ...new Set(
            notes.map((note) => getSubjectName(note.subject) || note.code)
        )
    ];
    if (notes.length === 1) {
        return {
            title: "Nouvelle note",
            body: `${subjects[0]}. Touchez pour la voir.`
        };
    }
    const shown = subjects.slice(0, 3).join(", ");
    return {
        title: `${notes.length} nouvelles notes`,
        body: `${shown}${subjects.length > 3 ? "…" : ""}. Touchez pour les voir.`
    };
}

// Nouvelles notes publiées sur WebAurion : une seule notification, qui ouvre Mes notes
export const notifyNewNotes = async (notes: Note[]) => {
    if (!Notifications || notes.length === 0) return;
    if (!useSettingsStore.getState().settings.noteNotifications) return;
    if ((await getNotificationPermission()) !== "granted") return;
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                ...newNotesNotification(notes),
                data: { [NOTIFICATION_URL_KEY]: "/notes" }
            },
            trigger: null
        });
    } catch (error) {
        console.error("Impossible d'afficher la notification de note", error);
    }
};

// Cours déplacé, changement de salle, cours ajouté ou retiré sur WebAurion :
// une notification, qui ouvre le planning
export const notifyPlanningChanges = async (changes: PlanningChange[]) => {
    if (!Notifications || changes.length === 0) return;
    if (!useSettingsStore.getState().settings.planningNotifications) return;
    if ((await getNotificationPermission()) !== "granted") return;
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                ...planningChangesNotification(changes),
                data: { [NOTIFICATION_URL_KEY]: "/planning" }
            },
            trigger: null
        });
    } catch (error) {
        console.error(
            "Impossible d'afficher la notification de planning",
            error
        );
    }
};

// Nouvelle version de l'app téléchargée (mise à jour OTA) : à installer depuis le menu
export const notifyAppUpdateReady = async () => {
    if (!Notifications) return;
    if ((await getNotificationPermission()) !== "granted") return;
    try {
        await Notifications.scheduleNotificationAsync({
            content: {
                title: "Mise à jour disponible",
                body: "Une nouvelle version de Studysen est prête. Ouvrez l'app pour l'installer."
            },
            trigger: null
        });
    } catch (error) {
        console.error(
            "Impossible d'afficher la notification de mise à jour",
            error
        );
    }
};

// Écoute des touchers de notification (null sur le web et dans Expo Go)
export const notificationsModule = Notifications;

// Reprogramme les rappels de justification (48 h et 12 h avant la fin du délai de 72 h)
// pour chaque absence encore à justifier ; annule ceux qui ne servent plus.
// skipIds : absences déjà justifiées depuis l'app (en attente de validation ISEN).
export const syncAbsenceReminders = async (
    absences: Absence[],
    skipIds: ReadonlySet<string> = new Set()
) => {
    if (!Notifications) return;
    try {
        const enabled =
            useSettingsStore.getState().settings.absenceReminders &&
            (await getNotificationPermission()) === "granted";
        const wanted = new Map<
            string,
            { date: Date; title: string; body: string; url: string }
        >();
        if (enabled) {
            for (const absence of absences) {
                if (!canJustify(absence) || skipIds.has(absence.id)) continue;
                const what = absence.course || absence.discipline || "un cours";
                const day = shortDate(absence.date);
                for (const { hoursLeft, date } of justificationReminders(
                    absence
                )) {
                    wanted.set(
                        `${ABSENCE_REMINDER_PREFIX}${absence.id}-${hoursLeft}`,
                        {
                            date,
                            title: `Plus que ${hoursLeft} h pour justifier`,
                            body: `Absence en ${what}${day ? ` du ${day}` : ""}. Touchez pour envoyer votre justificatif.`,
                            url: `/justify?absence=${encodeURIComponent(absence.id)}`
                        }
                    );
                }
            }
        }

        const scheduled =
            await Notifications.getAllScheduledNotificationsAsync();
        await Promise.all(
            scheduled
                .filter(
                    (request) =>
                        request.identifier.startsWith(
                            ABSENCE_REMINDER_PREFIX
                        ) && !wanted.has(request.identifier)
                )
                .map((request) =>
                    Notifications.cancelScheduledNotificationAsync(
                        request.identifier
                    )
                )
        );
        // Même identifiant : la notification programmée est remplacée, jamais doublée
        for (const [identifier, reminder] of wanted) {
            await Notifications.scheduleNotificationAsync({
                identifier,
                content: {
                    title: reminder.title,
                    body: reminder.body,
                    data: { [NOTIFICATION_URL_KEY]: reminder.url }
                },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    date: reminder.date
                }
            });
        }
    } catch (error) {
        console.error(
            "Impossible de programmer les rappels de justification",
            error
        );
    }
};

// Vœux de Noël (25 décembre, 9 h) et du Nouvel An (1er janvier, minuit),
// programmés sur le téléphone : chaque utilisateur les reçoit, sans serveur.
// Même identifiant chaque année : reprogrammer ne crée jamais de doublon.
export const syncSeasonalGreetings = async () => {
    if (!Notifications) return;
    try {
        const enabled =
            useSettingsStore.getState().settings.seasonalGreetings &&
            (await getNotificationPermission()) === "granted";
        const { username } = useSettingsStore.getState().settings;
        const wanted = enabled
            ? upcomingGreetings(new Date(), getFirstNameFromName(username))
            : [];
        const scheduled =
            await Notifications.getAllScheduledNotificationsAsync();
        await Promise.all(
            scheduled
                .filter(
                    (request) =>
                        request.identifier.startsWith(GREETING_PREFIX) &&
                        !wanted.some((g) => g.identifier === request.identifier)
                )
                .map((request) =>
                    Notifications.cancelScheduledNotificationAsync(
                        request.identifier
                    )
                )
        );
        for (const greeting of wanted) {
            await Notifications.scheduleNotificationAsync({
                identifier: greeting.identifier,
                content: { title: greeting.title, body: greeting.body },
                trigger: {
                    type: Notifications.SchedulableTriggerInputTypes.DATE,
                    date: greeting.date
                }
            });
        }
    } catch (error) {
        console.error("Impossible de programmer les vœux de fêtes", error);
    }
};
