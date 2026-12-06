// Erreurs typées de WebAurion : le message technique (journaux) reste dans
// `message`, le texte à montrer à l'utilisateur dans `userMessage`.

export type AurionErrorKind =
    | "network" // Pas de connexion, serveur injoignable
    | "timeout" // WebAurion trop lent
    | "server" // Erreur 5xx de WebAurion
    | "session" // Session expirée ou accès refusé (401/403)
    | "http" // Autre code HTTP inattendu
    | "rejected" // Message de WebAurion/ISEN à montrer tel quel
    | "unexpected"; // Page inattendue, formulaire introuvable...

const DEFAULT_MESSAGES: Record<AurionErrorKind, string> = {
    network:
        "Impossible de joindre WebAurion. Vérifiez votre connexion internet puis réessayez.",
    timeout:
        "WebAurion met trop de temps à répondre. Réessayez dans quelques instants.",
    server: "WebAurion rencontre un problème en ce moment. Réessayez plus tard.",
    session: "Votre session a expiré. Reconnectez-vous puis réessayez.",
    http: "WebAurion a refusé la demande. Réessayez plus tard.",
    rejected: "WebAurion a refusé la demande.",
    unexpected:
        "WebAurion a renvoyé une réponse inattendue. Réessayez plus tard."
};

export class AurionError extends Error {
    public readonly userMessage: string;

    constructor(
        public readonly kind: AurionErrorKind,
        message?: string,
        userMessage?: string
    ) {
        super(message ?? DEFAULT_MESSAGES[kind]);
        this.name = "AurionError";
        this.userMessage = userMessage ?? DEFAULT_MESSAGES[kind];
    }
}

// Réponse HTTP en erreur : le corps (souvent une page HTML) ne sert qu'aux journaux
export class AurionHttpError extends AurionError {
    constructor(
        public readonly status: number,
        public readonly url: string,
        public readonly body: string = ""
    ) {
        super(
            status >= 500
                ? "server"
                : status === 401 || status === 403
                  ? "session"
                  : "http",
            `HTTP ${status} for ${url}`
        );
        this.name = "AurionHttpError";
    }
}

// Validation refusée par WebAurion (messages à montrer tels quels)
export class AurionFormError extends AurionError {
    constructor(public readonly messages: string[]) {
        const text = messages.join("\n");
        super("rejected", text, text);
        this.name = "AurionFormError";
    }
}

// Message lisible par un humain (ni balises, ni code HTTP, ni trace technique)
function isReadable(message: string): boolean {
    return (
        message.length > 0 &&
        message.length <= 300 &&
        !/[<>{}]|https?:\/\/|\bHTTP\b|viewstate|exception|undefined|null|TypeError|failed|network request/i.test(
            message
        )
    );
}

/**
 * Texte à montrer à l'utilisateur pour une erreur quelconque.
 * `overrides` adapte le texte d'un type d'erreur au contexte (envoi, connexion...).
 */
export function getUserErrorMessage(
    error: unknown,
    fallback: string,
    overrides: Partial<Record<AurionErrorKind, string>> = {}
): string {
    if (error instanceof AurionError) {
        if (error.kind === "rejected") {
            return isReadable(error.userMessage) ||
                error instanceof AurionFormError
                ? error.userMessage
                : (overrides.rejected ?? fallback);
        }
        return overrides[error.kind] ?? error.userMessage;
    }
    // Erreur de fetch native (réseau coupé, requête interrompue)
    if (error instanceof Error) {
        if (error.name === "AbortError") {
            return overrides.timeout ?? DEFAULT_MESSAGES.timeout;
        }
        if (/network|internet|offline|connection/i.test(error.message)) {
            return overrides.network ?? DEFAULT_MESSAGES.network;
        }
    }
    return fallback;
}
