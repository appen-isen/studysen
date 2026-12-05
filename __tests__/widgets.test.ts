import { Appearance } from "react-native";
import { palettes } from "@/constants/tokens";
import { loadStateFromStorage } from "@/stores/storage";
import {
    buildWidgetSnapshot,
    EMPTY_WIDGET_SNAPSHOT
} from "@/utils/widgetSync";
import { getWidgetColors, resolveWidgetTheme } from "@/widgets/android/theme";
import type { PlanningEvent } from "@/webAurion/utils/types";

// Seule frontière simulée : le stockage (réglage du thème lu en tâche de fond)
jest.mock("@/stores/storage", () => ({
    loadStateFromStorage: jest.fn()
}));
const mockLoadState = loadStateFromStorage as jest.MockedFunction<
    typeof loadStateFromStorage
>;

const event = (
    id: string,
    start: Date,
    end: Date,
    overrides: Partial<PlanningEvent> = {}
): PlanningEvent => ({
    id,
    title: `Cours ${id}`,
    subject: "Mathématiques",
    room: "A101",
    instructors: "",
    learners: "",
    start: start.toISOString(),
    end: end.toISOString(),
    className: "COURS",
    ...overrides
});

// « Maintenant » fixe : lundi 15 juin 2026, 10 h — les snapshots sont déterministes
const at = (h: number, day = 15) => new Date(2026, 5, day, h, 0, 0);

describe("widget theme", () => {
    afterEach(() => mockLoadState.mockReset());

    it("follows the app's stored preference over the phone's", async () => {
        mockLoadState.mockResolvedValue({ theme: "dark" });
        jest.spyOn(Appearance, "getColorScheme").mockReturnValue("light");
        expect(await resolveWidgetTheme()).toBe("dark");

        mockLoadState.mockResolvedValue({ theme: "light" });
        jest.spyOn(Appearance, "getColorScheme").mockReturnValue("dark");
        expect(await resolveWidgetTheme()).toBe("light");
        jest.restoreAllMocks();
    });

    it("follows the system when the preference is 'system' or missing", async () => {
        jest.spyOn(Appearance, "getColorScheme").mockReturnValue("dark");

        mockLoadState.mockResolvedValue({ theme: "system" });
        expect(await resolveWidgetTheme()).toBe("dark");

        mockLoadState.mockResolvedValue(null);
        expect(await resolveWidgetTheme()).toBe("dark");

        mockLoadState.mockResolvedValue({ theme: "toto" });
        expect(await resolveWidgetTheme()).toBe("dark");
        jest.restoreAllMocks();
    });

    it("maps the app palettes (card/foreground/mutedForeground)", () => {
        expect(getWidgetColors("light")).toEqual({
            background: palettes.light.card,
            textPrimary: palettes.light.foreground,
            textSecondary: palettes.light.mutedForeground
        });
        expect(getWidgetColors("dark")).toEqual({
            background: palettes.dark.card,
            textPrimary: palettes.dark.foreground,
            textSecondary: palettes.dark.mutedForeground
        });
    });
});

describe("buildWidgetSnapshot", () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(at(10));
    });
    afterEach(() => jest.useRealTimers());

    it("keeps only today's events, capped at 4, and finds the next course", () => {
        // 6 cours aujourd'hui (dont 2 déjà finis) + 1 demain
        const today = [8, 9, 11, 12, 13, 14].map((h) =>
            event(`t${h}`, at(h), at(h + 1))
        );
        const tomorrow = event("x", at(9, 16), at(10, 16));
        const snapshot = buildWidgetSnapshot([...today, tomorrow]);

        // Triés par heure, tronqués à 4
        expect(snapshot.todayEvents.map((e) => e.id)).toEqual([
            "t8",
            "t9",
            "t11",
            "t12"
        ]);
        // Prochain cours = le premier dont la fin n'est pas passée (11 h)
        expect(snapshot.nextEvent?.id).toBe("t11");
        expect(snapshot.nextEvent?.dayLabel).toBe("Aujourd'hui");
    });

    it("labels the next course 'Demain' when nothing is left today", () => {
        const past = event("past", at(7), at(8));
        const tomorrow = event("next", at(9, 16), at(10, 16));
        const snapshot = buildWidgetSnapshot([past, tomorrow]);

        expect(snapshot.nextEvent?.id).toBe("next");
        expect(snapshot.nextEvent?.dayLabel).toBe("Demain");
    });

    it("skips CONGES entries and returns the empty shape on a bare planning", () => {
        const off = event("off", at(11), at(12), {
            className: "CONGES"
        });
        const snapshot = buildWidgetSnapshot([off]);
        expect(snapshot.todayEvents).toHaveLength(0);
        expect(snapshot.nextEvent).toBeNull();

        const empty = buildWidgetSnapshot([]);
        expect(empty.todayEvents).toEqual(EMPTY_WIDGET_SNAPSHOT.todayEvents);
        expect(empty.nextEvent).toBeNull();
    });

    it("truncates long titles and carries room, times and subject color", () => {
        const e = event("x", at(11), at(12), { title: "A".repeat(60) });
        const [w] = buildWidgetSnapshot([e]).todayEvents;

        expect(w.title).toBe(`${"A".repeat(40)}...`);
        expect(w.room).toBe("A101");
        expect(w.dayLabel).toBe("Aujourd'hui");
        expect(w.start).toBe(e.start);
        expect(w.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    });
});
