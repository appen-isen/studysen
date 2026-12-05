// Silhouette affichée quand la photo est absente ou masquée
export type AvatarKind = "male" | "female" | "neutral";

// Réglage « Avatar par défaut » : choix de l'utilisateur, ou automatique
// (civilité lue sur WebAurion)
export type AvatarStyle = "auto" | AvatarKind;

// Civilité WebAurion : "male", "female", ou "unknown" (cherchée, non trouvée)
export type ProfileGender = "male" | "female" | "unknown";

// Le choix de l'utilisateur passe avant WebAurion ; sans information, silhouette neutre
export function resolveAvatarKind(
    style: AvatarStyle,
    gender: ProfileGender | undefined
): AvatarKind {
    if (style !== "auto") return style;
    return gender === "male" || gender === "female" ? gender : "neutral";
}

// Civilité écrite sur WebAurion ("Monsieur", "Mme", "Mr", "Female"...) → genre
export function genderFromCivility(text: string): "male" | "female" | null {
    const value = text.trim().toLowerCase().replace(/\.$/, "");
    if (
        /^(madame|mme|mademoiselle|mlle|mrs|ms|miss|f|féminin|feminin|female|woman|femme)$/.test(
            value
        )
    ) {
        return "female";
    }
    if (/^(monsieur|m|mr|mister|masculin|male|man|homme)$/.test(value)) {
        return "male";
    }
    return null;
}
