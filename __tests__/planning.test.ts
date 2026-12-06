import { getVisibleWeekDays, mergePlanning } from "@/utils/planning";
import { getCloserMonday, getParisHourFraction } from "@/utils/date";
import { PlanningEvent } from "@/webAurion/utils/types";

const makeEvent = (
    id: string,
    start: string,
    end: string,
    title = "Cours"
): PlanningEvent => ({
    id,
    title,
    subject: "Matière",
    room: "101",
    instructors: "Prof",
    learners: "Groupe",
    start,
    end,
    className: "COURS"
});

// Aurion régénère les identifiants à chaque chargement de semaine :
// deux semaines différentes portent les mêmes ids ("1", "2", ...)
describe("mergePlanning", () => {
    it("conserve les événements des autres semaines malgré les ids réutilisés", () => {
        const weekA = [
            makeEvent(
                "1",
                "2025-12-01T08:00:00+01:00",
                "2025-12-01T10:00:00+01:00",
                "Cours A"
            ),
            makeEvent(
                "2",
                "2025-12-02T10:00:00+01:00",
                "2025-12-02T12:00:00+01:00",
                "Cours B"
            )
        ];
        const weekB = [
            makeEvent(
                "1",
                "2025-11-24T08:00:00+01:00",
                "2025-11-24T10:00:00+01:00",
                "Cours C"
            ),
            makeEvent(
                "2",
                "2025-11-25T10:00:00+01:00",
                "2025-11-25T12:00:00+01:00",
                "Cours D"
            )
        ];

        const merged = mergePlanning(weekA, weekB);

        // Les 4 événements doivent survivre : ids identiques mais semaines différentes
        expect(merged).toHaveLength(4);
        expect(merged.map((e) => e.title).sort()).toEqual([
            "Cours A",
            "Cours B",
            "Cours C",
            "Cours D"
        ]);
    });

    it("remplace les événements de la semaine refetchée sans doublon", () => {
        const weekA = [
            makeEvent(
                "1",
                "2025-12-01T08:00:00+01:00",
                "2025-12-01T10:00:00+01:00"
            ),
            makeEvent(
                "2",
                "2025-12-02T10:00:00+01:00",
                "2025-12-02T12:00:00+01:00"
            )
        ];
        // Même semaine, un cours déplacé et un nouveau
        const refreshedWeekA = [
            makeEvent(
                "1",
                "2025-12-01T09:00:00+01:00",
                "2025-12-01T11:00:00+01:00"
            ),
            makeEvent(
                "3",
                "2025-12-03T14:00:00+01:00",
                "2025-12-03T16:00:00+01:00"
            )
        ];

        const merged = mergePlanning(weekA, refreshedWeekA);

        expect(merged).toHaveLength(2);
        expect(merged.map((e) => e.id).sort()).toEqual(["1", "3"]);
    });

    it("ne modifie pas le planning si la semaine récupérée est vide", () => {
        const weekA = [
            makeEvent(
                "1",
                "2025-12-01T08:00:00+01:00",
                "2025-12-01T10:00:00+01:00"
            )
        ];
        expect(mergePlanning(weekA, [])).toEqual(weekA);
    });
});

describe("getVisibleWeekDays", () => {
    const monday = getCloserMonday(new Date("2025-12-03T12:00:00+01:00"));
    const weekday = makeEvent(
        "1",
        "2025-12-01T08:00:00+01:00",
        "2025-12-01T10:00:00+01:00"
    );

    it("masque le samedi sans cours", () => {
        expect(getVisibleWeekDays([weekday], monday)).toEqual([
            "Lun",
            "Mar",
            "Mer",
            "Jeu",
            "Ven"
        ]);
    });

    it("affiche le samedi quand il a un cours", () => {
        const saturday = makeEvent(
            "2",
            "2025-12-06T09:00:00+01:00",
            "2025-12-06T12:00:00+01:00"
        );
        expect(getVisibleWeekDays([weekday, saturday], monday)).toHaveLength(6);
    });

    it("ignore les congés qui couvrent le samedi", () => {
        const holidays = {
            ...makeEvent(
                "3",
                "2025-12-01T08:00:00+01:00",
                "2025-12-06T18:00:00+01:00"
            ),
            className: "CONGES"
        };
        expect(getVisibleWeekDays([holidays], monday)).toHaveLength(5);
    });
});

// La vue semaine place les cours à l'heure de Paris.
describe("getParisHourFraction", () => {
    it("lit l'heure de Paris en hiver (UTC+1)", () => {
        expect(getParisHourFraction(Date.parse("2026-12-07T07:30:00Z"))).toBe(
            8.5
        );
    });

    it("lit l'heure de Paris en été (UTC+2)", () => {
        expect(getParisHourFraction(Date.parse("2026-06-08T12:00:00Z"))).toBe(
            14
        );
    });
});
