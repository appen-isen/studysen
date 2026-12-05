import { isFestiveSeason, upcomingGreetings } from "@/utils/season";
import { getFirstNameFromName } from "@/utils/account";

describe("festive season", () => {
    it("runs from December 1st to January 6th", () => {
        expect(isFestiveSeason(new Date(2026, 10, 30))).toBe(false);
        expect(isFestiveSeason(new Date(2026, 11, 1))).toBe(true);
        expect(isFestiveSeason(new Date(2027, 0, 6, 23, 59))).toBe(true);
        expect(isFestiveSeason(new Date(2027, 0, 7))).toBe(false);
    });
});

describe("season's greetings", () => {
    it("plans Christmas morning then New Year's midnight", () => {
        const greetings = upcomingGreetings(new Date(2026, 11, 5, 12, 0));
        expect(greetings.map((g) => [g.identifier, g.date])).toEqual([
            ["seasonal-christmas-2026", new Date(2026, 11, 25, 9, 0)],
            ["seasonal-new-year-2027", new Date(2027, 0, 1, 0, 0)]
        ]);
        expect(greetings[0].body).toBe(
            "Studysen vous souhaite un joyeux Noël !"
        );
        expect(greetings[1].title).toBe("Bonne année 2027 🎉");
        expect(greetings[1].body).toBe(
            "Studysen vous souhaite une excellente année 2027 !"
        );
    });

    it("drops greetings already past and those too far away", () => {
        const afterChristmas = upcomingGreetings(new Date(2026, 11, 26));
        expect(afterChristmas.map((g) => g.identifier)).toEqual([
            "seasonal-new-year-2027"
        ]);
        expect(upcomingGreetings(new Date(2026, 5, 1))).toEqual([]);
    });
});

describe("greetings with the student's first name", () => {
    it("reads the usual first name from the WebAurion name", () => {
        expect(getFirstNameFromName("Level Sony Dilane MBANGO")).toBe("Sony");
        expect(getFirstNameFromName("Camille Martin")).toBe("Camille");
        expect(getFirstNameFromName("Jean-Paul DUPONT")).toBe("Jean-Paul");
        expect(getFirstNameFromName("")).toBe("");
    });

    it("addresses the student by name, without any dash", () => {
        const [christmas, newYear] = upcomingGreetings(
            new Date(2026, 11, 5),
            "Sony"
        );
        expect(christmas.body).toBe(
            "Studysen vous souhaite un joyeux Noël, Sony !"
        );
        expect(newYear.body).toBe(
            "Studysen vous souhaite une excellente année 2027, Sony !"
        );
        for (const text of [
            christmas.title,
            christmas.body,
            newYear.title,
            newYear.body
        ]) {
            expect(text).not.toMatch(/[—–]/);
        }
    });
});
