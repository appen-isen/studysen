import { bytesToBase64 } from "@/utils/base64";
import Session from "@/webAurion/api/Session";
import {
    getProfilePhotoSrc,
    getSidebarMenuId,
    MENU_LABELS,
    normalizeMenuLabel
} from "@/webAurion/utils/AurionUtils";

// Seule frontière simulée : le réseau (expo/fetch). Données inventées uniquement.
const mockFetch = jest.fn();
jest.mock("expo/fetch", () => ({
    fetch: (...args: unknown[]) => mockFetch(...args)
}));

const BASE = "https://web.isen-ouest.fr/webAurion";
const PHOTO_SRC =
    "/webAurion/javax.faces.resource/dynamiccontent.properties.xhtml?ln=primefaces&pfdrid=abc&pfdrt=sc";

// Structure de la page "My personal information" (TeacherPage.xhtml)
const personalInfoPage = `
<html><body><form id="form" action="/webAurion/faces/TeacherPage.xhtml">
  <img id="form:tabPanelPrincipalFormulaireSupport:composant_0_1:photo" src="${PHOTO_SRC.replace(/&/g, "&amp;")}" alt="" />
  <label class="ev_libelle"><span class="ev_libelle">Personal Email </span></label>
  <label class="ev_libelle"><span class="ev_libelle">Email</span></label>
  <span class="composant-type-string">camille.martin@exemple.fr</span>
  <label class="ev_libelle"><span class="ev_libelle">Lastname</span></label>
  <span class="composant-type-string">MARTIN</span>
  <label class="ev_libelle"><span class="ev_libelle">Father email</span></label>
  <span class="composant-type-string">parent@exemple.fr</span>
</form></body></html>`;

const planningPage = `<form><input name="javax.faces.ViewState" value="VS-1" /></form>`;
// Réponse partielle de la rubrique "My account" (barre latérale)
const accountSidebar = `<ul>
  <li><a onclick="PrimeFaces.ab({params:{'form:sidebar_menuid':'0_0'}})"><span class="ui-menuitem-text">My personal information</span></a></li>
  <li><a onclick="PrimeFaces.ab({params:{'form:sidebar_menuid':'0_1'}})"><span class="ui-menuitem-text">Documents to upload</span></a></li>
</ul>`;

const PHOTO_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const response = (
    body: string | Uint8Array,
    { status = 200, location, type = "text/html" }: { status?: number; location?: string; type?: string } = {}
) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    headers: {
        get: (name: string) =>
            name.toLowerCase() === "location"
                ? location ?? null
                : name.toLowerCase() === "content-type"
                  ? type
                  : null
    },
    text: async () => (typeof body === "string" ? body : ""),
    arrayBuffer: async () => (typeof body === "string" ? new ArrayBuffer(0) : body.buffer)
});

type Init = { method: string; body?: string };
const calls = () => mockFetch.mock.calls as [string, Init][];

beforeEach(() => mockFetch.mockReset());

describe("personal information page", () => {

    it("reads the photo address", () => {
        expect(getProfilePhotoSrc(personalInfoPage)).toBe(PHOTO_SRC);
    });

    it("finds menus whether WebAurion is in French or English", () => {
        expect(getSidebarMenuId(accountSidebar, MENU_LABELS.personalInfo)).toBe("0_0");
        const englishSchooling = `<a onclick="x({'form:sidebar_menuid':'1_3'})"><span class="ui-menuitem-text">My grades</span></a>`;
        expect(getSidebarMenuId(englishSchooling, MENU_LABELS.notes)).toBe("1_3");
        expect(getSidebarMenuId(englishSchooling, "Mes notes")).toBeNull();
    });

    it("finds « Mes inscriptions année en cours » (real WebAurion menu)", () => {
        // Extrait du menu Scolarité de WebAurion ISEN Ouest
        const schoolingSidebar = `<ul>
  <li><a onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar':'form:sidebar','form:sidebar_menuid':'1_6'}).submit('form');return false;"><span class="ui-menuitem-text">Inscription TOEIC</span></a></li>
  <li><a onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar':'form:sidebar','form:sidebar_menuid':'1_7'}).submit('form');return false;"><span class="ui-menuitem-text">Mes inscriptions année en cours</span></a></li>
  <li><a onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar':'form:sidebar','form:sidebar_menuid':'1_8'}).submit('form');return false;"><span class="ui-menuitem-text">Mes indisponibilités</span></a></li>
</ul>`;
        expect(getSidebarMenuId(schoolingSidebar, MENU_LABELS.registrations)).toBe("1_7");
        // Ni « Inscription TOEIC » ni « Mes indisponibilités »
        expect(getSidebarMenuId(schoolingSidebar, MENU_LABELS.unavailability)).toBe("1_8");
    });

    it("always opens the logged-in student's own planning, never a group or room planning", () => {
        // Menu réel : rubriques racine (plannings des groupes / salles) puis Scolarité
        const sidebar = `<ul>
  <li class="submenu_299102"><a href="#"><span class="ui-menuitem-text">Plannings des groupes</span></a></li>
  <li class="submenu_317228"><a href="#"><span class="ui-menuitem-text">Plannings des salles</span></a></li>
  <li><a onclick="x({'form:sidebar_menuid':'1_0'})"><span class="ui-menuitem-text">Mes notes</span></a></li>
  <li><a onclick="x({'form:sidebar_menuid':'1_1'})"><span class="ui-menuitem-text">Mes absences</span></a></li>
  <li><a onclick="x({'form:sidebar_menuid':'1_2'})"><span class="ui-menuitem-text">Mon planning (apprenant)</span></a></li>
</ul>`;
        expect(getSidebarMenuId(sidebar, MENU_LABELS.planning)).toBe("1_2");
    });

    it("tolerates small label variations (case, accents, « de l' »)", () => {
        const variant = `<a onclick="x({'form:sidebar_menuid':'1_7'})"><span class="ui-menuitem-text">MES INSCRIPTIONS DE L’ANNEE EN COURS</span></a>`;
        expect(getSidebarMenuId(variant, MENU_LABELS.registrations)).toBe("1_7");
        expect(normalizeMenuLabel("Mes inscriptions de l'année en cours")).toBe(
            normalizeMenuLabel("Mes inscriptions année en cours")
        );
    });

    it("encodes bytes in base64 like the standard encoder", () => {
        for (const bytes of [PHOTO_BYTES, new Uint8Array([1]), new Uint8Array([1, 2]), new Uint8Array([])]) {
            expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
        }
    });
});

describe("Session.fetchPersonalInfo", () => {
    function mockNavigation(photo = response(PHOTO_BYTES, { type: "image/jpeg" })) {
        mockFetch
            .mockResolvedValueOnce(response(planningPage)) // GET Planning.xhtml
            .mockResolvedValueOnce(response(accountSidebar)) // POST rubrique My account
            .mockResolvedValueOnce(response("", { status: 302, location: "/webAurion/faces/TeacherPage.xhtml" }))
            .mockResolvedValueOnce(response(personalInfoPage)) // GET TeacherPage.xhtml
            .mockResolvedValueOnce(photo); // GET photo
    }

    it("opens My account → My personal information and downloads the photo", async () => {
        mockNavigation();
        const info = await new Session().fetchPersonalInfo();

        // Seules la photo et la civilité sortent de la page : ni email
        // (personnel ou des parents), ni téléphone, adresse ou date de naissance
        expect(Object.keys(info).sort()).toEqual(["gender", "photo"]);
        expect(JSON.stringify(info)).not.toContain("@");
        expect(info.photo).toBe(`data:image/jpeg;base64,${Buffer.from(PHOTO_BYTES).toString("base64")}`);

        // Rubrique "Mon compte" (291850) puis sous-menu trouvé par son libellé
        expect(new URLSearchParams(calls()[1][1].body).get("webscolaapp.Sidebar.ID_SUBMENU")).toBe(
            "submenu_291850"
        );
        expect(new URLSearchParams(calls()[2][1].body).get("form:sidebar_menuid")).toBe("0_0");
        expect(calls()[4][0]).toBe(`https://web.isen-ouest.fr${PHOTO_SRC}`);
    });

    it("ignores a photo response that is not an image (expired session)", async () => {
        mockNavigation(response("<html>login</html>", { type: "text/html" }));
        const info = await new Session().fetchPersonalInfo();
        expect(info.photo).toBeUndefined();
        expect(info).not.toHaveProperty("email");
    });

    it("does nothing for the demo account", async () => {
        const session = new Session();
        await session.login("demo", "demo");
        await expect(session.fetchPersonalInfo()).resolves.toEqual({});
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("falls back to the first entry of My account when the label is unknown", async () => {
        const frenchSidebar = `<ul>
  <li><a onclick="x({'form:sidebar_menuid':'0_0'})"><span class="ui-menuitem-text">Ma fiche</span></a></li>
  <li><a onclick="x({'form:sidebar_menuid':'0_1'})"><span class="ui-menuitem-text">Documents à déposer</span></a></li>
</ul>`;
        mockFetch
            .mockResolvedValueOnce(response(planningPage))
            .mockResolvedValueOnce(response(frenchSidebar))
            .mockResolvedValueOnce(response(personalInfoPage))
            .mockResolvedValueOnce(response(PHOTO_BYTES, { type: "image/jpeg" }));
        const info = await new Session().fetchPersonalInfo();
        expect(new URLSearchParams(calls()[2][1].body).get("form:sidebar_menuid")).toBe("0_0");
        expect(info).not.toHaveProperty("email");
    });

    it("fails clearly, listing the menus received, when My account is empty", async () => {
        mockFetch
            .mockResolvedValueOnce(response(planningPage))
            .mockResolvedValueOnce(response("<ul></ul>"));
        await expect(new Session().fetchPersonalInfo()).rejects.toThrow(
            "Sidebar menu ID not found, subMenuName: profil (menus reçus : aucun)"
        );
    });
});
