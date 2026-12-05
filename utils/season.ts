// Fêtes de fin d'année : décorations du 1er décembre au 6 janvier (Épiphanie inclus)
export function isFestiveSeason(now = new Date()): boolean {
    const month = now.getMonth();
    const day = now.getDate();
    return month === 11 || (month === 0 && day <= 6);
}

export type Greeting = {
    identifier: string; // unique par fête et par année : jamais programmée deux fois
    date: Date;
    title: string;
    body: string;
};

// Préfixe des vœux programmés (conservés quand les rappels de cours sont reprogrammés)
export const GREETING_PREFIX = "seasonal-";

// Vœux à venir dans les 60 prochains jours : Noël le 25 décembre à 9 h,
// Nouvel An le 1er janvier à minuit. Avec le prénom s'il est connu.
export function upcomingGreetings(
    now = new Date(),
    firstName = ""
): Greeting[] {
    const year = now.getFullYear();
    const to = firstName ? `, ${firstName}` : "";
    const candidates: Greeting[] = [year, year + 1].flatMap((y) => [
        {
            identifier: `${GREETING_PREFIX}christmas-${y}`,
            date: new Date(y, 11, 25, 9, 0),
            title: "Joyeux Noël 🎄",
            body: `Studysen vous souhaite un joyeux Noël${to} !`
        },
        {
            identifier: `${GREETING_PREFIX}new-year-${y}`,
            date: new Date(y, 0, 1, 0, 0),
            title: `Bonne année ${y} 🎉`,
            body: `Studysen vous souhaite une excellente année ${y}${to} !`
        }
    ]);
    const horizon = now.getTime() + 60 * 24 * 3600 * 1000;
    return candidates
        .filter(
            (greeting) =>
                greeting.date.getTime() > now.getTime() &&
                greeting.date.getTime() <= horizon
        )
        .sort((a, b) => a.date.getTime() - b.date.getTime());
}
