import { useEffect } from "react";
import { useRouter, type Href } from "expo-router";
import {
    NOTIFICATION_URL_KEY,
    notificationsModule as Notifications
} from "@/utils/notificationConfig";
import { skipReleaseNotesThisLaunch } from "@/services/releaseNotes";
import useNotificationsInbox, {
    type InboxItem
} from "@/stores/notificationsInboxStore";

type ReceivedNotification = {
    date: number;
    request: {
        identifier: string;
        content: {
            title?: string | null;
            body?: string | null;
            data?: unknown;
        };
    };
};
type Response = { notification: ReceivedNotification };

// Adresse interne portée par une notification ("/justify?absence=..."), sinon null
export function notificationUrl(
    notification: ReceivedNotification | null | undefined
): string | null {
    const data = notification?.request.content.data;
    if (!data || typeof data !== "object") return null;
    const url = (data as Record<string, unknown>)[NOTIFICATION_URL_KEY];
    return typeof url === "string" && url.startsWith("/") ? url : null;
}

// Élément de l'historique « Notifications reçues »
export function toInboxItem(notification: ReceivedNotification): InboxItem {
    // Date en secondes sur certaines plateformes, en millisecondes sur d'autres
    const date =
        notification.date < 1e12 ? notification.date * 1000 : notification.date;
    return {
        key: `${notification.request.identifier}@${Math.round(date / 1000)}`,
        title: notification.request.content.title ?? "",
        body: notification.request.content.body ?? "",
        date,
        url: notificationUrl(notification)
    };
}

// Notifications encore affichées dans le centre de notifications du téléphone
// (reçues pendant que l'app était fermée) : ajoutées à l'historique
export async function collectPresentedNotifications() {
    if (!Notifications) return;
    try {
        const presented = await Notifications.getPresentedNotificationsAsync();
        useNotificationsInbox.getState().add(presented.map(toInboxItem));
    } catch {
        // Historique incomplet, sans conséquence
    }
}

// Range chaque notification reçue dans l'historique et ouvre la page liée
// à une notification touchée, y compris quand elle a lancé l'app
export function useNotificationRouting() {
    const router = useRouter();

    useEffect(() => {
        if (!Notifications) return;
        const remember = (notification: ReceivedNotification) =>
            useNotificationsInbox.getState().add([toInboxItem(notification)]);
        const handled = new Set<string>();
        const open = (response: Response | null, delayMs = 0) => {
            if (!response) return;
            remember(response.notification);
            const url = notificationUrl(response.notification);
            const id = response.notification.request.identifier;
            if (!url || handled.has(id)) return;
            handled.add(id);
            setTimeout(() => router.push(url as Href), delayMs);
        };

        // Démarrage à froid : la notification qui a ouvert l'app
        const last = Notifications.getLastNotificationResponse?.();
        if (last) {
            // Ouverte pour une page précise : pas de fiche « Nouveautés » par-dessus
            if (notificationUrl(last.notification))
                skipReleaseNotesThisLaunch();
            // Après la redirection de démarrage (accueil ou connexion)
            open(last, 600);
            Notifications.clearLastNotificationResponse?.();
        }
        void collectPresentedNotifications();
        const received =
            Notifications.addNotificationReceivedListener(remember);
        const responses = Notifications.addNotificationResponseReceivedListener(
            (response) => open(response)
        );
        return () => {
            received.remove();
            responses.remove();
        };
    }, [router]);
}
