// Bornes du cadre d'une image de post : une affiche très haute ou une bannière
// très large est recadrée (centrée) au lieu d'envahir l'écran ou de devenir une
// bande fine. Fil : de 4:5 à 2:1, comme X. Détail : jusqu'à 9:16 (affiche entière).
const FEED_RATIO = { min: 4 / 5, max: 2 };
const DETAIL_RATIO = { min: 9 / 16, max: 2 };

// Ratio (largeur / hauteur) du cadre ; 16:9 tant que l'image n'est pas chargée
export function postImageRatio(
    real: number | undefined,
    details = false
): number {
    const { min, max } = details ? DETAIL_RATIO : FEED_RATIO;
    return Math.min(max, Math.max(min, real ?? 16 / 9));
}
