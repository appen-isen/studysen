import useSessionStore from "@/stores/sessionStore";
import {
    EMPTY_EVENT_DETAILS,
    EventDetails
} from "@/webAurion/utils/PlanningUtils";
import { PlanningEvent } from "@/webAurion/utils/types";
import { useEffect, useState } from "react";

// Cache des détails déjà récupérés (évite une requête à chaque ouverture d'un même cours)
const detailsCache = new Map<string, EventDetails>();

// Récupère le détail d'un cours à la demande (non fourni avec l'emploi du temps :
// description, discipline, type d'enseignement, indicateur d'épreuve)
// enabled: permet de ne lancer la requête que lorsque le cours est réellement affiché
export default function useEventDetails(
    event: PlanningEvent,
    enabled: boolean
): { details: EventDetails; loading: boolean } {
    const session = useSessionStore((state) => state.session);
    // Résultat rapporté à l'identifiant du cours (le cours affiché peut changer)
    const [fetched, setFetched] = useState<{
        id: string;
        details: EventDetails;
    } | null>(null);
    // Identifiant du dernier cours dont la requête a échoué
    const [failedId, setFailedId] = useState<string | null>(null);

    const details =
        detailsCache.get(event.id) ??
        (fetched?.id === event.id ? fetched.details : EMPTY_EVENT_DETAILS);
    // En cours de chargement : rien de disponible pour ce cours et aucun échec connu
    const loading =
        enabled &&
        !!session &&
        !detailsCache.has(event.id) &&
        fetched?.id !== event.id &&
        failedId !== event.id;

    useEffect(() => {
        if (!enabled || !session || detailsCache.has(event.id)) return;

        // Permet d'ignorer la réponse si le cours affiché a changé entre temps
        let isCurrentEvent = true;

        session
            .getPlanningApi()
            .fetchEventDetails(event)
            .then((fetchedDetails) => {
                // On ne met en cache que les requêtes réussies
                detailsCache.set(event.id, fetchedDetails);
                if (isCurrentEvent) {
                    setFetched({ id: event.id, details: fetchedDetails });
                }
            })
            .catch(() => {
                // L'erreur est déjà affichée dans les logs par l'API
                if (isCurrentEvent) {
                    setFailedId(event.id);
                }
            });

        return () => {
            isCurrentEvent = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, event.id, session]);

    return { details, loading };
}
