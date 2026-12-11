jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
// Version installée (expo.version), modifiable par test
let mockVersion = "1.9.0";
jest.mock("expo-constants", () => ({
    __esModule: true,
    default: {
        get expoConfig() {
            return { version: mockVersion };
        }
    }
}));
const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockParams: { from?: string } = {};
jest.mock("expo-router", () => ({
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams
}));
// Fiche rendue à plat : le contenu suffit ici
jest.mock("@/components/Sheet", () => ({
    Sheet: ({ children }: { children: React.ReactNode }) => children
}));

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import WhatsNew from "@/app/(modals)/whats-new";
import type { ReleaseNote } from "@/constants/releaseNotes";
import { RELEASE_NOTES } from "@/constants/releaseNotes";
import {
    compareVersions,
    initializeReleaseNotes,
    latestReleaseNotes,
    markReleaseNotesSeen,
    pendingReleaseNotes,
    releaseNotesBetween,
    resetReleaseNotesState,
    setLaunchReleaseNotes,
    skipReleaseNotesThisLaunch
} from "@/services/releaseNotes";
import { loadStateFromStorage } from "@/stores/storage";
import useSettingsStore from "@/stores/settingsStore";

const note = (version: string): ReleaseNote => ({
    version,
    date: "2026-12-09",
    features: [`Nouveauté ${version}`],
    fixes: []
});
const NOTES = [note("1.10.0"), note("1.9.1"), note("1.9.0"), note("1.8.0")];

const logged = { loggedIn: true, enabled: true };

beforeEach(() => {
    mockVersion = "1.9.0";
    mockParams = {};
    resetReleaseNotesState();
    jest.clearAllMocks();
});

describe("compareVersions", () => {
    it("compare numériquement chaque partie", () => {
        expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
        expect(compareVersions("1.9.0", "1.9.0")).toBe(0);
        expect(compareVersions("1.9", "1.9.1")).toBeLessThan(0);
    });
});

describe("releaseNotesBetween", () => {
    it("versions après la dernière vue, jusqu'à l'installée, au plus deux", () => {
        expect(
            releaseNotesBetween("1.8.0", "1.10.0", NOTES).map((n) => n.version)
        ).toEqual(["1.10.0", "1.9.1"]);
        expect(
            releaseNotesBetween("1.9.0", "1.9.1", NOTES).map((n) => n.version)
        ).toEqual(["1.9.1"]);
    });

    it("sans version vue : les deux dernières jusqu'à l'installée", () => {
        expect(
            releaseNotesBetween(null, "1.9.1", NOTES).map((n) => n.version)
        ).toEqual(["1.9.1", "1.9.0"]);
    });

    it("ignore une entrée rédigée pour une version pas encore installée", () => {
        expect(releaseNotesBetween("1.9.0", "1.9.0", NOTES)).toEqual([]);
    });
});

describe("latestReleaseNotes", () => {
    it("dernière version publiée qui a des nouveautés", () => {
        expect(latestReleaseNotes("1.9.2", NOTES)[0].version).toBe("1.9.1");
    });
});

describe("pendingReleaseNotes", () => {
    it("après une mise à jour : nouveautés de la version installée", async () => {
        markReleaseNotesSeen("1.8.0");
        expect(pendingReleaseNotes(logged).map((n) => n.version)).toEqual([
            "1.9.0"
        ]);
    });

    it("première mise à jour avec cet écran : les deux dernières versions", () => {
        // 1.8.0 → 1.9.0 : aucune version vue enregistrée
        expect(pendingReleaseNotes(logged).map((n) => n.version)).toEqual([
            "1.9.0",
            "1.8.0"
        ]);
    });

    it("une seule fois : rien après avoir vu la version", () => {
        markReleaseNotesSeen("1.9.0");
        expect(pendingReleaseNotes(logged)).toEqual([]);
    });

    it("première installation (pas connecté) : rien, la version est notée", async () => {
        expect(pendingReleaseNotes({ loggedIn: false, enabled: true })).toEqual(
            []
        );
        expect(await loadStateFromStorage("releaseNotes")).toEqual({
            lastSeenVersion: "1.9.0"
        });
    });

    it("réglage désactivé : rien, et pas de rattrapage plus tard", () => {
        markReleaseNotesSeen("1.8.0");
        expect(pendingReleaseNotes({ loggedIn: true, enabled: false })).toEqual(
            []
        );
        expect(pendingReleaseNotes(logged)).toEqual([]);
    });

    it("ouverte par une notification : reportée au prochain lancement", () => {
        markReleaseNotesSeen("1.8.0");
        skipReleaseNotesThisLaunch();
        expect(pendingReleaseNotes(logged)).toEqual([]);
        resetReleaseNotesState();
        markReleaseNotesSeen("1.8.0");
        expect(pendingReleaseNotes(logged)).toHaveLength(1);
    });

    it("version sans nouveautés rédigées : rien à montrer", () => {
        mockVersion = "1.9.5";
        markReleaseNotesSeen("1.9.0");
        expect(pendingReleaseNotes(logged)).toEqual([]);
    });

    it("relit la dernière version vue au démarrage", async () => {
        markReleaseNotesSeen("1.9.0");
        resetReleaseNotesState();
        await initializeReleaseNotes();
        expect(pendingReleaseNotes(logged)).toEqual([]);
    });
});

describe("chaque entrée des nouveautés", () => {
    it("a une version X.Y.Z, une date et au moins une ligne", () => {
        for (const entry of RELEASE_NOTES) {
            expect(entry.version).toMatch(/^\d+\.\d+\.\d+$/);
            expect(Number.isNaN(Date.parse(entry.date))).toBe(false);
            expect(entry.features.length + entry.fixes.length).toBeGreaterThan(
                0
            );
        }
    });
});

describe("écran Nouveautés", () => {
    it("au lancement : montre la mise à jour et la marque comme vue", async () => {
        mockParams = { from: "launch" };
        setLaunchReleaseNotes([RELEASE_NOTES[0]]);
        await render(<WhatsNew />);
        expect(screen.getByText("Nouveautés", { exact: true })).toBeTruthy();
        expect(screen.getByText(RELEASE_NOTES[0].features[0])).toBeTruthy();
        expect(pendingReleaseNotes(logged)).toEqual([]);

        fireEvent.press(screen.getByText("Continuer"));
        expect(mockRouter.back).toHaveBeenCalled();
    });

    it("« Ne plus afficher » désactive le réglage et ferme la fiche", async () => {
        mockParams = { from: "launch" };
        setLaunchReleaseNotes([RELEASE_NOTES[0]]);
        await render(<WhatsNew />);
        fireEvent.press(screen.getByText("Ne plus afficher"));
        expect(useSettingsStore.getState().settings.showReleaseNotes).toBe(
            false
        );
        expect(mockRouter.back).toHaveBeenCalled();
    });

    it("depuis les réglages : dernière version, sans « Ne plus afficher »", async () => {
        await render(<WhatsNew />);
        expect(
            screen.getByText("Version 1.9.0", {
                exact: false
            })
        ).toBeTruthy();
        expect(screen.queryByText("Ne plus afficher")).toBeNull();
    });
});
