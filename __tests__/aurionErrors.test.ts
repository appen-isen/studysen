import {
    AurionError,
    AurionFormError,
    AurionHttpError,
    getUserErrorMessage
} from "@/webAurion/api/errors";

const FALLBACK = "L'envoi a échoué.";
const HTML =
    '<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN"><html><head>';

describe("getUserErrorMessage", () => {
    it("n'affiche jamais le HTML d'une erreur 500", () => {
        const error = new AurionHttpError(
            500,
            "/faces/FormulaireIndisponibilite.xhtml",
            HTML
        );
        expect(error.kind).toBe("server");
        const message = getUserErrorMessage(error, FALLBACK);
        expect(message).not.toMatch(/<|HTTP|xhtml/);
        expect(
            getUserErrorMessage(error, FALLBACK, { server: "Serveur KO" })
        ).toBe("Serveur KO");
    });

    it("classe les codes HTTP", () => {
        expect(new AurionHttpError(403, "/x").kind).toBe("session");
        expect(new AurionHttpError(404, "/x").kind).toBe("http");
    });

    it("montre tels quels les messages de validation de WebAurion", () => {
        const error = new AurionFormError(["La date de fin est obligatoire."]);
        expect(getUserErrorMessage(error, FALLBACK)).toBe(
            "La date de fin est obligatoire."
        );
    });

    it("remplace un message refusé illisible par le message par défaut", () => {
        const error = new AurionError("rejected", HTML, HTML);
        expect(getUserErrorMessage(error, FALLBACK)).toBe(FALLBACK);
    });

    it("masque les erreurs techniques inconnues", () => {
        expect(
            getUserErrorMessage(new Error("Viewstate not found"), FALLBACK)
        ).toBe(FALLBACK);
        expect(getUserErrorMessage("boom", FALLBACK)).toBe(FALLBACK);
    });

    it("reconnaît une coupure réseau native", () => {
        expect(
            getUserErrorMessage(
                new TypeError("Network request failed"),
                FALLBACK
            )
        ).toMatch(/connexion internet/);
    });
});
