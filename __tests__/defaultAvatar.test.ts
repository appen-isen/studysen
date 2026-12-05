import { genderFromCivility, resolveAvatarKind } from "@/utils/avatar";
import { getProfileGender } from "@/webAurion/utils/AurionUtils";

describe("default avatar", () => {
    it("follows the student's own choice first", () => {
        expect(resolveAvatarKind("female", "male")).toBe("female");
        expect(resolveAvatarKind("neutral", "female")).toBe("neutral");
    });

    it("uses the WebAurion civility in automatic mode, else stays neutral", () => {
        expect(resolveAvatarKind("auto", "male")).toBe("male");
        expect(resolveAvatarKind("auto", "female")).toBe("female");
        expect(resolveAvatarKind("auto", "unknown")).toBe("neutral");
        expect(resolveAvatarKind("auto", undefined)).toBe("neutral");
    });

    it("understands civilities in French and English", () => {
        expect(genderFromCivility("Monsieur")).toBe("male");
        expect(genderFromCivility("M.")).toBe("male");
        expect(genderFromCivility("Mr")).toBe("male");
        expect(genderFromCivility("Madame")).toBe("female");
        expect(genderFromCivility("Mme")).toBe("female");
        expect(genderFromCivility("Ms.")).toBe("female");
        expect(genderFromCivility("Étudiant")).toBeNull();
    });

    it("reads the civility from the personal information page", () => {
        const page = (civility: string) => `<form>
            <label class="ev_libelle"><span class="ev_libelle">Lastname</span></label>
            <span class="composant-type-string">MARTIN</span>
            <label class="ev_libelle"><span class="ev_libelle">Civilité</span></label>
            <span class="composant-type-string">${civility}</span>
        </form>`;
        expect(getProfileGender(page("Madame"))).toBe("female");
        expect(getProfileGender(page("Monsieur"))).toBe("male");
        // Fiche ISEN Ouest en anglais : libellé « Sex », valeur « Male »
        expect(
            getProfileGender(
                `<form><label class="ev_libelle"><span class="ev_libelle">Sex</span></label><span class="composant-type-string">Male</span></form>`
            )
        ).toBe("male");
        // Sans libellé de civilité : rien n'est deviné (pas même depuis le prénom)
        expect(
            getProfileGender(
                `<form><span class="ev_libelle">Firstname</span><span class="composant-type-string">Camille</span></form>`
            )
        ).toBeNull();
    });
});
