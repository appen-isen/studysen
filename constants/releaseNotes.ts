// Nouveautés montrées aux étudiants au premier lancement après une mise à jour.
//
// Une entrée par version, la plus récente en premier. La version doit être
// exactement celle de app.json (expo.version) : c'est celle proposée par la PR
// de Release Please (voir docs/RELEASES.md). Sans entrée pour la version
// installée, aucun écran n'apparaît.
//
// Écrire pour un étudiant, pas pour un développeur : ce qui change pour lui,
// en une phrase courte, sans nom technique (pas de « SSO », « OTA », « cache »...).
export type ReleaseNote = {
    version: string;
    // Date de publication, ISO (AAAA-MM-JJ)
    date: string;
    features: string[];
    fixes: string[];
};

export const RELEASE_NOTES: ReleaseNote[] = [
    {
        version: "1.9.0",
        date: "2026-12-09",
        features: [
            "Vous restez connecté à WebAurion, même après une longue absence.",
            "Les mises à jour s'installent toutes seules, sans passer par le store.",
            "Un bouton « Mettre à jour » apparaît quand une nouvelle version sort sur le store.",
            "Découvrez les nouveautés de chaque mise à jour, comme ici.",
            "Vous pouvez correctement signaler les bugs avec une capture d'écran intégrée"
        ],
        fixes: [
            "Les absences en attente de justification s'affichent correctement.",
            "Une absence déjà déclarée n'est plus proposée à la justification.",
            "Votre promo s'affiche correctement, y compris en alternance.",
            "Les notifications de nouvelles absences fonctionnent correctement."
        ]
    },
    {
        version: "1.8.0",
        date: "2026-12-07",
        features: [
            "Choisissez la couleur des boutons dans Réglages > Affichage.",
            "L'onglet Profil peut aller dans la barre du bas ou dans le menu."
        ],
        fixes: []
    }
];
