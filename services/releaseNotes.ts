import Constants from "expo-constants";
import { RELEASE_NOTES, type ReleaseNote } from "@/constants/releaseNotes";
import { loadStateFromStorage, saveStateToStorage } from "@/stores/storage";

// Dernière version dont les nouveautés ont été vues (ou passées). Gardée à part
// des réglages : elle survit à la déconnexion, pour ne pas remontrer l'écran.
const STORAGE_KEY = "releaseNotes";

// Au plus deux versions d'un coup (mise à jour après une longue absence)
const MAX_VERSIONS = 2;

let lastSeenVersion: string | null = null;
let skipThisLaunch = false;

// Version installée (expo.version de app.json)
export function currentAppVersion(): string | null {
    return Constants.expoConfig?.version ?? null;
}

// Compare deux versions "X.Y.Z" : négatif si a < b, 0 si égales, positif si a > b
export function compareVersions(a: string, b: string): number {
    const pa = a.split(".").map((part) => parseInt(part, 10) || 0);
    const pb = b.split(".").map((part) => parseInt(part, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

// Nouveautés des versions publiées après `since` jusqu'à `current` incluse,
// la plus récente en premier, au plus deux.
// Sans `since` (première mise à jour qui a cet écran, version précédente
// inconnue) : les dernières versions publiées jusqu'à l'installée, pour qu'une
// version sautée (ex. 1.9.0, jamais sortie sur les stores) ne soit pas perdue.
export function releaseNotesBetween(
    since: string | null,
    current: string,
    notes: ReleaseNote[] = RELEASE_NOTES
): ReleaseNote[] {
    return notes
        .filter(
            (note) =>
                compareVersions(note.version, current) <= 0 &&
                (!since || compareVersions(note.version, since) > 0)
        )
        .sort((a, b) => compareVersions(b.version, a.version))
        .slice(0, MAX_VERSIONS);
}

// Nouveautés de la version installée, ou de la dernière version qui en a
// (ouverture depuis les réglages)
export function latestReleaseNotes(
    current: string | null = currentAppVersion(),
    notes: ReleaseNote[] = RELEASE_NOTES
): ReleaseNote[] {
    const latest = notes
        .filter(
            (note) => !current || compareVersions(note.version, current) <= 0
        )
        .sort((a, b) => compareVersions(b.version, a.version))[0];
    return latest ? [latest] : [];
}

export async function initializeReleaseNotes() {
    const stored = await loadStateFromStorage(STORAGE_KEY);
    lastSeenVersion =
        stored &&
        typeof stored === "object" &&
        typeof (stored as { lastSeenVersion?: unknown }).lastSeenVersion ===
            "string"
            ? (stored as { lastSeenVersion: string }).lastSeenVersion
            : null;
}

export function markReleaseNotesSeen(version = currentAppVersion()) {
    if (!version) return;
    lastSeenVersion = version;
    void saveStateToStorage(STORAGE_KEY, { lastSeenVersion: version });
}

// L'app a été ouverte par une notification : l'étudiant vient faire quelque
// chose de précis, l'écran attendra le prochain lancement
export function skipReleaseNotesThisLaunch() {
    skipThisLaunch = true;
}

// Nouveautés à montrer à ce lancement ([] : rien à montrer).
// - Première installation (pas encore connecté) : rien de nouveau pour lui.
// - Écran désactivé dans les réglages : la version est notée comme vue.
// - Mise à jour depuis une version sans cet écran : les deux dernières versions.
export function pendingReleaseNotes({
    loggedIn,
    enabled
}: {
    loggedIn: boolean;
    enabled: boolean;
}): ReleaseNote[] {
    const current = currentAppVersion();
    if (!current) return [];
    if (lastSeenVersion && compareVersions(current, lastSeenVersion) <= 0) {
        return [];
    }
    if (!loggedIn || !enabled) {
        markReleaseNotesSeen(current);
        return [];
    }
    if (skipThisLaunch) return [];
    const notes = releaseNotesBetween(lastSeenVersion, current);
    if (notes.length === 0) markReleaseNotesSeen(current);
    return notes;
}

// Nouveautés décidées au lancement, lues par l'écran « Nouveautés »
let launchNotes: ReleaseNote[] = [];

export function setLaunchReleaseNotes(notes: ReleaseNote[]) {
    launchNotes = notes;
}

// Une seule lecture : une réouverture depuis les réglages montre la version installée
export function takeLaunchReleaseNotes(): ReleaseNote[] {
    const notes = launchNotes;
    launchNotes = [];
    return notes;
}

// Tests uniquement
export function resetReleaseNotesState() {
    lastSeenVersion = null;
    skipThisLaunch = false;
    launchNotes = [];
}
