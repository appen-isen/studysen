import {
    describeChange,
    diffPlanning,
    planningChangesNotification
} from "@/utils/planningChanges";
import type { PlanningEvent } from "@/webAurion/utils/types";
import { planningWeeksToSync } from "@/utils/planning";

// Paris en hiver : UTC+1
const event = (
    id: string,
    title: string,
    start: string,
    end: string,
    room = "B204",
    className = "COURS"
): PlanningEvent => ({
    id,
    title,
    subject: title,
    room,
    instructors: "",
    learners: "",
    start,
    end,
    className
});

const NOW = new Date("2026-12-07T08:00:00+01:00");
const algo = event(
    "1",
    "Algorithmique",
    "2026-12-10T10:00:00+01:00",
    "2026-12-10T12:00:00+01:00"
);
const reseau = event(
    "2",
    "Réseaux",
    "2026-12-11T14:00:00+01:00",
    "2026-12-11T16:00:00+01:00"
);

describe("changements de planning", () => {
    it("ignore les identifiants régénérés par WebAurion", () => {
        expect(
            diffPlanning(
                [algo, reseau],
                [
                    { ...algo, id: "99" },
                    { ...reseau, id: "98" }
                ],
                NOW
            )
        ).toEqual([]);
    });

    it("repère un cours déplacé", () => {
        const moved = {
            ...algo,
            id: "7",
            start: "2026-12-10T14:00:00+01:00",
            end: "2026-12-10T16:00:00+01:00"
        };
        const changes = diffPlanning([algo, reseau], [moved, reseau], NOW);
        expect(changes).toEqual([
            { kind: "moved", before: algo, after: moved }
        ]);
        expect(describeChange(changes[0])).toBe(
            "Algorithmique : jeu. 10 déc. 10:00 → 14:00"
        );
    });

    it("repère un changement de salle", () => {
        const room = { ...algo, room: "C101" };
        const changes = diffPlanning([algo], [room], NOW);
        expect(changes[0].kind).toBe("room");
        expect(describeChange(changes[0])).toBe(
            "Algorithmique (jeu. 10 déc. 10:00) : salle B204 → C101"
        );
    });

    it("repère un cours retiré et un cours ajouté", () => {
        const math = event(
            "3",
            "Mathématiques",
            "2026-12-09T08:00:00+01:00",
            "2026-12-09T10:00:00+01:00",
            "A101"
        );
        const changes = diffPlanning([algo, reseau], [algo, math], NOW);
        expect(changes.map((change) => change.kind)).toEqual([
            "added",
            "cancelled"
        ]);
        expect(planningChangesNotification(changes)).toEqual({
            title: "2 changements dans ton planning",
            body: "Mathématiques, mer. 9 déc. 08:00, salle A101\nRéseaux, ven. 11 déc. 14:00 : retiré du planning"
        });
    });

    it("ignore les cours passés et les congés", () => {
        const past = event(
            "4",
            "Anglais",
            "2026-12-07T07:00:00+01:00",
            "2026-12-07T07:45:00+01:00"
        );
        const holiday = event(
            "5",
            "Vacances",
            "2026-12-12T00:00:00+01:00",
            "2026-12-12T23:00:00+01:00",
            "",
            "CONGES"
        );
        expect(diffPlanning([past, holiday, algo], [algo], NOW)).toEqual([]);
    });

    it("titre une notification pour un seul changement", () => {
        expect(
            planningChangesNotification([{ kind: "cancelled", before: reseau }])
        ).toEqual({
            title: "Cours retiré",
            body: "Réseaux, ven. 11 déc. 14:00 : retiré du planning"
        });
    });
});

describe("fenêtre glissante des 7 prochains jours", () => {
    // Semaine du lundi 7 décembre 2026
    const at = (day: number) => new Date(2026, 11, day, 18, 0);

    it("relit la semaine suivante le vendredi et le samedi seulement", () => {
        expect(planningWeeksToSync(at(7))).toEqual([0]); // lundi
        expect(planningWeeksToSync(at(10))).toEqual([0]); // jeudi
        expect(planningWeeksToSync(at(11))).toEqual([0, 1]); // vendredi
        expect(planningWeeksToSync(at(12))).toEqual([0, 1]); // samedi
        // Dimanche : la semaine « en cours » est déjà la suivante
        expect(planningWeeksToSync(at(13))).toEqual([0]);
    });
});
