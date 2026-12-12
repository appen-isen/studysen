import { fitFontSize } from "@/utils/responsive";
import { formatFullDate } from "@/utils/date";

// Largeurs sur un écran de 360 dp ; les ratios (7,44 et 2,7) sont les largeurs
// réelles des textes en Mona Sans, rapportées à la taille de police
describe("fitFontSize", () => {
    it("garde la taille normale quand le texte tient", () => {
        expect(fitFontSize("Physique", 60, 7.5, 10)).toBe(10);
    });

    it("réduit légèrement Mathématiques pour l'afficher en entier", () => {
        const size = fitFontSize("Mathématiques", 60, 7.5, 10);
        expect(size * 7.44).toBeLessThanOrEqual(60);
        expect(size).toBeGreaterThan(7.5);
    });

    it("affiche les horaires en entier, avec ou sans le samedi", () => {
        for (const width of [27, 21.6]) {
            const size = fitFontSize("09:00", width, 7, 10);
            expect(size * 2.7).toBeLessThanOrEqual(width);
        }
    });

    it("ne descend pas sous la taille minimale", () => {
        expect(fitFontSize("Mathématiques", 10, 7.5, 10)).toBe(7.5);
    });
});

describe("formatFullDate", () => {
    it("affiche l'heure de Paris", () => {
        expect(formatFullDate(new Date("2026-12-11T08:00:00Z"))).toBe(
            "11/12/2026 — 09:00"
        );
    });
});
