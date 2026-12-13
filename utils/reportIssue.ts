import Constants from "expo-constants";

// Signalement envoyé en issue GitHub (publique) : jamais le nom de l'étudiant,
// seulement sa promo, pour garder les issues anonymes.
export type ReportInput = {
    isSuggestion: boolean;
    title: string;
    description: string;
    reproductionSteps?: string;
    promo?: string | null;
    // Diagnostic d'une promo mal détectée : origine et groupes d'inscription
    promoSource?: string | null;
    registrationGroups?: string[] | null;
    appVersion?: string | null;
    // « Marque : modèle (OS version) », seulement si l'étudiant l'accepte
    device?: string | null;
};

// Titre de l'issue choisi par l'étudiant : "[Bug] Le planning reste vide"
export const TITLE_MAX_LENGTH = 80;

// Version installée (expo.version de app.json), envoyée avec chaque signalement
export function currentAppVersion(): string | null {
    return Constants.expoConfig?.version ?? null;
}

export function buildReportIssue(input: ReportInput): {
    title: string;
    body: string;
} {
    const kind = input.isSuggestion ? "Suggestion" : "Bug";
    const title = `[${kind}] ${input.title.trim()}`;
    const sections: [string, string][] = input.isSuggestion
        ? [["Suggestion", input.description.trim()]]
        : [
              ["Description du problème", input.description.trim()],
              [
                  "Étapes pour reproduire",
                  input.reproductionSteps?.trim() || "Non précisées"
              ]
          ];
    sections.push(
        ["Promo", input.promo?.trim() || "Non renseignée"],
        ["Version de Studysen", input.appVersion || "Inconnue"]
    );
    if (input.promoSource) {
        const groups = input.registrationGroups?.length
            ? `\n${input.registrationGroups.map((g) => `- ${g}`).join("\n")}`
            : "";
        sections.push(["Promo détectée via", `${input.promoSource}${groups}`]);
    }
    if (input.device) sections.push(["Appareil", input.device]);
    const body = sections
        .map(([label, value]) => `**${label} :**\n${value}`)
        .join("\n\n");
    return { title, body };
}
