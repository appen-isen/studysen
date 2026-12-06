import Session from "@/webAurion/api/Session";
import { UNAVAILABILITY_FORM_PAGE, UNAVAILABILITY_READ_PAGE } from "@/webAurion/__fixtures__/aurionAbsences";
import {
    getKeycloakError,
    getKeycloakLoginAction,
    isInvalidCredentialsMessage,
    isKeycloakLoginPage,
    resolveRedirectUrl
} from "@/webAurion/utils/AurionUtils";

// Seule frontière simulée : le réseau (expo/fetch)
const mockFetch = jest.fn();
jest.mock("expo/fetch", () => ({
    fetch: (...args: unknown[]) => mockFetch(...args)
}));

const BASE = "https://web.isen-ouest.fr/webAurion";
// Pages reproduisant la structure réelle des serveurs de l'ISEN
const ACTION =
    "https://auth3.isen-ouest.fr/realms/ISEN/login-actions/authenticate?session_code=abc&execution=def&client_id=webAurion&tab_id=xyz";
const keycloakPage = (error = "") => `
<html><head><title>Se connecter à ISEN Ouest</title></head><body>
  ${error ? `<span id="input-error" class="kc-feedback-text">${error}</span>` : ""}
  <form id="kc-form-login" action="${ACTION.replace(/&/g, "&amp;")}" method="post">
    <input name="username" /><input name="password" type="password" />
    <input type="hidden" name="credentialId" />
  </form>
</body></html>`;
const loginPage = (error = "") =>
    `<html><head><title>Page de connexion</title></head><body>${error}
  <form id="formulaireSpring" method="post" action="/webAurion/login"></form></body></html>`;
const aurionHome = (name: string) =>
    `<html><body><ul><li class="ui-widget-header"><h3>${name}</h3></li></ul></body></html>`;

// Réponse simulée ; `location` en fait une redirection
const response = (html: string, status = 200, location?: string) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    headers: { get: (name: string) => (name.toLowerCase() === "location" ? location ?? null : null) },
    text: async () => html
});
const redirect = (location: string, status = 302) => response("", status, location);

type Init = { method: string; body?: string; redirect?: string; headers: Record<string, string> };
const calls = () => mockFetch.mock.calls as [string, Init][];

beforeEach(() => {
    mockFetch.mockReset();
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("page parsing", () => {
    it("recognises the ISEN single sign-on form and decodes its action URL", () => {
        expect(isKeycloakLoginPage(keycloakPage())).toBe(true);
        expect(isKeycloakLoginPage(loginPage())).toBe(false);
        expect(getKeycloakLoginAction(keycloakPage())).toBe(ACTION);
        expect(getKeycloakError(keycloakPage("Identifiant ou mot de passe invalide."))).toBe(
            "Identifiant ou mot de passe invalide."
        );
        expect(getKeycloakError(keycloakPage())).toBeNull();
    });

    it("tells credential errors from other Keycloak messages", () => {
        expect(isInvalidCredentialsMessage("Nom d'utilisateur ou mot de passe invalide.")).toBe(true);
        expect(isInvalidCredentialsMessage("Invalid username or password.")).toBe(true);
        expect(isInvalidCredentialsMessage("Action expirée. Merci de continuer la connexion.")).toBe(false);
    });

    it("resolves absolute and relative redirect locations", () => {
        const current = `${BASE}/faces/Login.xhtml?cb=1`;
        expect(resolveRedirectUrl("https://auth3.isen-ouest.fr/x", current)).toBe("https://auth3.isen-ouest.fr/x");
        expect(resolveRedirectUrl("/webAurion/faces/MainMenuPage.xhtml", current)).toBe(
            `${BASE}/faces/MainMenuPage.xhtml`
        );
        expect(resolveRedirectUrl("MainMenuPage.xhtml", current)).toBe(`${BASE}/faces/MainMenuPage.xhtml`);
        expect(resolveRedirectUrl("//auth3.isen-ouest.fr/y", current)).toBe("https://auth3.isen-ouest.fr/y");
    });
});

describe("Session.login (WebAurion form)", () => {
    it("follows the post-login redirect itself, so the new session cookie is used", async () => {
        mockFetch
            .mockResolvedValueOnce(response(loginPage())) // GET faces/Login.xhtml
            .mockResolvedValueOnce(redirect("/webAurion/faces/MainMenuPage.xhtml")) // POST /login
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN"))); // GET accueil

        const session = new Session();
        await expect(session.login(" cmartin ", "s3cret")).resolves.toBe(true);
        expect(session.getUsername()).toBe("Camille MARTIN");

        const [loginUrl, loginInit] = calls()[0];
        expect(loginUrl).toMatch(/\/faces\/Login\.xhtml\?cb=\d+$/);
        expect(loginInit.method).toBe("GET");

        const [postUrl, postInit] = calls()[1];
        expect(postUrl).toBe(`${BASE}/login`);
        expect(postInit.method).toBe("POST");
        const body = new URLSearchParams(postInit.body);
        expect(body.get("username")).toBe("cmartin"); // espaces retirés
        expect(body.get("password")).toBe("s3cret"); // mot de passe intact

        // 302 après un POST : on continue en GET, sans corps ni Content-Type
        const [homeUrl, homeInit] = calls()[2];
        expect(homeUrl).toBe(`${BASE}/faces/MainMenuPage.xhtml`);
        expect(homeInit.method).toBe("GET");
        expect(homeInit.body).toBeUndefined();
        expect(homeInit.headers["Content-Type"]).toBeUndefined();

        // Jamais de suivi automatique (cookies figés par expo/fetch sur iOS)
        expect(calls().every(([, init]) => init.redirect === "manual")).toBe(true);
    });

    it("returns false when WebAurion rejects the credentials", async () => {
        mockFetch
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(response(loginPage("Login ou mot de passe invalide")));
        await expect(new Session().login("cmartin", "wrong")).resolves.toBe(false);
    });

    it("fails loudly on an unexpected page instead of pretending to be logged in", async () => {
        mockFetch
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(response("<html><body>Maintenance</body></html>"));
        await expect(new Session().login("cmartin", "s3cret")).rejects.toThrow("page inattendue");
    });

    it("stops after too many redirects", async () => {
        mockFetch
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValue(redirect("/webAurion/login"));
        await expect(new Session().login("cmartin", "s3cret")).rejects.toThrow("Trop de redirections");
    });

    it("keeps the method and body on a 307 redirect", async () => {
        mockFetch
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(redirect("/webAurion/login2", 307))
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN")));
        await new Session().login("cmartin", "s3cret");
        const [, init] = calls()[2];
        expect(init.method).toBe("POST");
        expect(new URLSearchParams(init.body).get("username")).toBe("cmartin");
    });

    it("keeps the offline demo account", async () => {
        const session = new Session();
        await expect(session.login("demo", "demo")).resolves.toBe(true);
        expect(session.isDemo()).toBe(true);
        expect(mockFetch).not.toHaveBeenCalled();
    });
});

describe("Session.login (ISEN single sign-on fallback)", () => {
    const toKeycloak = () =>
        mockFetch
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(redirect("https://auth3.isen-ouest.fr/realms/ISEN/protocol/cas/login?service=x"))
            .mockResolvedValueOnce(response(keycloakPage()));

    it("posts to Keycloak and follows the redirects back to WebAurion", async () => {
        toKeycloak()
            .mockResolvedValueOnce(redirect(`${BASE}//login/cas?ticket=ST-1`))
            .mockResolvedValueOnce(redirect("/webAurion/faces/MainMenuPage.xhtml"))
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN")));

        await expect(new Session().login("cmartin", "s3cret")).resolves.toBe(true);
        const kcPost = calls().find(([url]) => url === ACTION)!;
        expect(kcPost[1].method).toBe("POST");
        expect(new URLSearchParams(kcPost[1].body).has("credentialId")).toBe(true);
    });

    it("returns false when Keycloak rejects the credentials", async () => {
        toKeycloak().mockResolvedValueOnce(
            response(keycloakPage("Nom d'utilisateur ou mot de passe invalide."))
        );
        await expect(new Session().login("cmartin", "wrong")).resolves.toBe(false);
    });

    it("shows Keycloak's own message when it is not about the credentials", async () => {
        toKeycloak().mockResolvedValueOnce(
            response(keycloakPage("Action expirée. Merci de continuer la connexion."))
        );
        await expect(new Session().login("cmartin", "s3cret")).rejects.toThrow("Action expirée");
    });
});

describe("Session.fetchUnavailabilityFormInfo", () => {
    it("reopens Schooling when its first menu submission only returns the list", async () => {
        const menu = `<a onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar_menuid':'1_8'}).submit('form')">
            <span class="ui-menuitem-text">My unavailability</span>
        </a>`;
        const planning = `<form id="form" action="/webAurion/faces/Planning.xhtml">
            <input type="hidden" name="javax.faces.ViewState" value="planning-state">
            <input type="hidden" name="form:idInit" value="planning-init">
            ${menu}
            <script>chargerSousMenu = function() {PrimeFaces.ab({s:"form:j_idt45",u:"form:sidebar"});}</script>
        </form>`;
        const list = `<form id="form" action="/webAurion/faces/FormulaireIndisponibilite.xhtml">
            <button name="form:listAdd">Ajouter</button>
        </form>`;
        mockFetch
            .mockResolvedValueOnce(response(planning))
            .mockResolvedValueOnce(response(list))
            .mockResolvedValueOnce(response(planning))
            .mockResolvedValueOnce(response(`<partial-response><changes>
                <update id="form:sidebar"><![CDATA[${menu}]]></update>
                <update id="javax.faces.ViewState"><![CDATA[sidebar-state]]></update>
            </changes></partial-response>`))
            .mockResolvedValueOnce(response(UNAVAILABILITY_READ_PAGE))
            .mockResolvedValueOnce(response(UNAVAILABILITY_FORM_PAGE));

        await expect(new Session().fetchUnavailabilityFormInfo()).resolves.toMatchObject({
            defaultReason: "12030120"
        });
        expect(calls()).toHaveLength(6);
        const firstMenu = new URLSearchParams(calls()[1][1].body);
        const secondMenu = new URLSearchParams(calls()[4][1].body);
        expect(firstMenu.get("form:idInit")).toBe("planning-init");
        expect(new URLSearchParams(calls()[3][1].body).get("javax.faces.source"))
            .toBe("form:j_idt45");
        expect(secondMenu.get("javax.faces.ViewState")).toBe("sidebar-state");
        expect(secondMenu.get("form:sidebar_menuid")).toBe("1_8");
        expect(new URLSearchParams(calls()[5][1].body).get("javax.faces.source"))
            .toBe("form:j_idt228");
    });
});
