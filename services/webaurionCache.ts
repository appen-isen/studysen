import useCacheStore, {
    peekCache,
    type CacheEntries,
    type CacheKey
} from "@/stores/cacheStore";
import useSessionStore from "@/stores/sessionStore";

// Formulaires WebAurion (motifs, pays, campus...) : ils ne changent presque
// jamais, on les relit au plus tous les 3 jours. L'envoi relit de toute façon
// le formulaire du moment.
const FORM_MAX_AGE = 3 * 24 * 60 * 60 * 1000;
// Périodes à l'international : relues à chaque ouverture de la page (affichage
// immédiat du cache pendant ce temps) ; un préchargement plus récent suffit.
const PERIODS_MAX_AGE = 60 * 1000;

// Lectures en cours : un préchargement et l'ouverture de la page partagent la
// même requête au lieu d'en lancer deux dans la file WebAurion.
const inflight = new Map<CacheKey, Promise<unknown>>();

type Options = {
    // Relire même si le cache est récent
    force?: boolean;
    // Demande de l'utilisateur : passe devant la synchronisation de fond
    urgent?: boolean;
};

async function cached<K extends CacheKey>(
    key: K,
    maxAge: number,
    fetch: (urgent: boolean) => Promise<CacheEntries[K]>,
    { force = false, urgent = true }: Options
): Promise<CacheEntries[K]> {
    const entry = peekCache(key);
    if (!force && entry && Date.now() - entry.fetchedAt < maxAge) {
        return entry.data;
    }
    const running = inflight.get(key) as Promise<CacheEntries[K]> | undefined;
    if (running) return running;
    const request = fetch(urgent)
        .then((data) => {
            useCacheStore.getState().put(key, data);
            return data;
        })
        .finally(() => inflight.delete(key));
    inflight.set(key, request);
    return request;
}

function requireSession() {
    const { session } = useSessionStore.getState();
    if (!session) throw new Error("Session WebAurion absente");
    return session;
}

// Motifs et champs du formulaire d'indisponibilité (écran « Justifier »)
export function getUnavailabilityFormInfo(options: Options = {}) {
    return cached(
        "unavailabilityForm",
        FORM_MAX_AGE,
        (urgent) => requireSession().fetchUnavailabilityFormInfo({ urgent }),
        options
    );
}

// Champs du formulaire « Saisir une période FISE »
export function getInternationalFormInfo(options: Options = {}) {
    return cached(
        "internationalForm",
        FORM_MAX_AGE,
        (urgent) => requireSession().fetchInternationalFormInfo({ urgent }),
        options
    );
}

// Périodes déclarées à l'international
export function getInternationalPeriods(options: Options = {}) {
    return cached(
        "internationalPeriods",
        PERIODS_MAX_AGE,
        (urgent) => requireSession().fetchInternationalPeriods({ urgent }),
        options
    );
}

// Préchargement silencieux, derrière la synchronisation (jamais urgent) :
// l'écran suivant s'ouvrira avec ses données déjà prêtes
export function prefetch(load: (options: Options) => Promise<unknown>): void {
    if (!useSessionStore.getState().session) return;
    load({ urgent: false }).catch((error) =>
        console.warn("Préchargement WebAurion impossible :", error)
    );
}
