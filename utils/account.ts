// Initiales d'un nom complet
export function getFirstLetters(username: string): string {
    const firstLetters = username.split(" ").map((name) => name.charAt(0));
    return firstLetters.join("");
}

// Prénom usuel depuis le nom WebAurion ("Level Sony Dilane MBANGO" → "Sony") :
// on ignore le préfixe de niveau affiché par WebAurion et le nom de famille,
// écrit en majuscules. À défaut, premier mot du nom.
export function getFirstNameFromName(username: string): string {
    const words = username.trim().split(/\s+/).filter(Boolean);
    const withoutPrefix = /^(level|niveau)$/i.test(words[0] ?? "")
        ? words.slice(1)
        : words;
    const given = withoutPrefix.find(
        (word) => word !== word.toUpperCase() || word.length === 1
    );
    return given ?? withoutPrefix[0] ?? "";
}
