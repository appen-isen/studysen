import Session from "@/webAurion/api/Session";
import { UNAVAILABILITY_FORM_PAGE, UNAVAILABILITY_READ_PAGE } from "@/webAurion/__fixtures__/aurionAbsences";
import {
    getKeycloakError,
    getKeycloakLoginAction,
    isInvalidCredentialsMessage,
    isKeycloakLoginPage,
    isLoginResponse,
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

describe("expired session", () => {
    const DATA = `<html><body><div id="form:j_idt1">Planning</div></body></html>`;

    it("recognises a login page received instead of data", () => {
        expect(isLoginResponse(`${BASE}/faces/Planning.xhtml`, DATA)).toBe(false);
        expect(isLoginResponse(ACTION, keycloakPage())).toBe(true);
        expect(isLoginResponse(`${BASE}/faces/Planning.xhtml`, loginPage())).toBe(true);
        expect(isLoginResponse(`${BASE}/faces/Login.xhtml?cb=1`, "<html></html>")).toBe(true);
        // Requête Ajax JSF redirigée vers la connexion
        expect(
            isLoginResponse(
                `${BASE}/faces/Planning.xhtml`,
                `<?xml version="1.0"?><partial-response><redirect url="/webAurion/faces/Login.xhtml"></redirect></partial-response>`
            )
        ).toBe(true);
    });

    it("logs in again with the saved credentials and replays the request once", async () => {
        const session = new Session();
        const reauthenticate = jest.fn(async () => true);
        session.setReauthenticator(reauthenticate);
        mockFetch
            // Session expirée : WebAurion renvoie vers l'authentification ISEN
            .mockResolvedValueOnce(redirect(ACTION))
            .mockResolvedValueOnce(response(keycloakPage()))
            // Après reconnexion : les données
            .mockResolvedValueOnce(response(DATA));
        await expect(
            session.exclusive(() => session.sendGET<string>("/faces/Planning.xhtml"))
        ).resolves.toBe(DATA);
        expect(reauthenticate).toHaveBeenCalledTimes(1);
    });

    it("reports the expired session when it cannot log in again", async () => {
        const session = new Session();
        session.setReauthenticator(async () => false);
        mockFetch.mockResolvedValue(response(loginPage()));
        await expect(
            session.exclusive(() => session.sendGET<string>("/faces/Planning.xhtml"))
        ).rejects.toMatchObject({ kind: "session" });
    });

    it("reopens WebAurion through ISEN single sign-on, without a password", async () => {
        const session = new Session();
        mockFetch
            // WebAurion → ISEN (session SSO valide) → retour sur WebAurion
            .mockResolvedValueOnce(redirect(ACTION))
            .mockResolvedValueOnce(redirect(`${BASE}/faces/MainMenuPage.xhtml`))
            .mockResolvedValueOnce(response(aurionHome("MARTIN Camille")));
        await expect(session.resumeSso()).resolves.toBe(true);
        expect(session.getUsername()).toBe("MARTIN Camille");
        expect(calls().some(([, init]) => init.body?.includes("password"))).toBe(false);
    });

    it("needs the password once the single sign-on session has expired", async () => {
        const session = new Session();
        mockFetch.mockResolvedValueOnce(redirect(ACTION)).mockResolvedValueOnce(response(keycloakPage()));
        await expect(session.resumeSso()).resolves.toBe(false);
    });

    it("does not treat the login form as an error while logging in", async () => {
        const session = new Session();
        mockFetch
            .mockResolvedValueOnce(response(loginPage())) // GET "/"
            .mockResolvedValueOnce(response(loginPage())) // GET faces/Login.xhtml
            .mockResolvedValueOnce(response(aurionHome("MARTIN Camille")));
        await expect(session.login("cmartin", "s3cret")).resolves.toBe(true);
    });
});

// GET "/" sans redirection vers l'ISEN : connexion par le formulaire de WebAurion
const noSso = () => mockFetch.mockResolvedValueOnce(response(loginPage()));

describe("Session.login (WebAurion form fallback)", () => {
    it("follows the post-login redirect itself, so the new session cookie is used", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage())) // GET faces/Login.xhtml
            .mockResolvedValueOnce(redirect("/webAurion/faces/MainMenuPage.xhtml")) // POST /login
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN"))); // GET accueil

        const session = new Session();
        await expect(session.login(" cmartin ", "s3cret")).resolves.toBe(true);
        expect(session.getUsername()).toBe("Camille MARTIN");

        const [loginUrl, loginInit] = calls()[1];
        expect(loginUrl).toMatch(/\/faces\/Login\.xhtml\?cb=\d+$/);
        expect(loginInit.method).toBe("GET");

        const [postUrl, postInit] = calls()[2];
        expect(postUrl).toBe(`${BASE}/login`);
        expect(postInit.method).toBe("POST");
        const body = new URLSearchParams(postInit.body);
        expect(body.get("username")).toBe("cmartin"); // espaces retirés
        expect(body.get("password")).toBe("s3cret"); // mot de passe intact

        // 302 après un POST : on continue en GET, sans corps ni Content-Type
        const [homeUrl, homeInit] = calls()[3];
        expect(homeUrl).toBe(`${BASE}/faces/MainMenuPage.xhtml`);
        expect(homeInit.method).toBe("GET");
        expect(homeInit.body).toBeUndefined();
        expect(homeInit.headers["Content-Type"]).toBeUndefined();

        // Jamais de suivi automatique (cookies figés par expo/fetch sur iOS)
        expect(calls().every(([, init]) => init.redirect === "manual")).toBe(true);
    });

    it("returns false when WebAurion rejects the credentials", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(response(loginPage("Login ou mot de passe invalide")));
        await expect(new Session().login("cmartin", "wrong")).resolves.toBe(false);
    });

    it("fails loudly on an unexpected page instead of pretending to be logged in", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(response("<html><body>Maintenance</body></html>"));
        await expect(new Session().login("cmartin", "s3cret")).rejects.toThrow("page inattendue");
    });

    it("stops after too many redirects", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValue(redirect("/webAurion/login"));
        await expect(new Session().login("cmartin", "s3cret")).rejects.toThrow("Trop de redirections");
    });

    it("keeps the method and body on a 307 redirect", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage()))
            .mockResolvedValueOnce(redirect("/webAurion/login2", 307))
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN")));
        await new Session().login("cmartin", "s3cret");
        const [, init] = calls()[3];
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

describe("Session.login (ISEN single sign-on first)", () => {
    // GET "/" → authentification ISEN (CAS) → formulaire Keycloak
    const toKeycloak = () =>
        mockFetch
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
        const body = new URLSearchParams(kcPost[1].body);
        expect(body.has("credentialId")).toBe(true);
        // Session SSO durable, réutilisable sans mot de passe
        expect(body.get("rememberMe")).toBe("on");
        // Le formulaire de WebAurion n'est pas utilisé
        expect(calls().some(([url]) => url === `${BASE}/login`)).toBe(false);
    });

    it("still follows Keycloak when WebAurion's own form redirects there", async () => {
        noSso()
            .mockResolvedValueOnce(response(loginPage())) // GET faces/Login.xhtml
            .mockResolvedValueOnce(redirect(ACTION.replace("login-actions/authenticate", "protocol/cas/login")))
            .mockResolvedValueOnce(response(keycloakPage()))
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN")));
        await expect(new Session().login("cmartin", "s3cret")).resolves.toBe(true);
    });

    it("closes an open single sign-on session before logging in with the typed credentials", async () => {
        mockFetch
            .mockResolvedValueOnce(response(aurionHome("Autre COMPTE"))) // SSO d'un compte inconnu
            .mockResolvedValueOnce(response("", 200)) // cas/logout
            .mockResolvedValueOnce(redirect("https://auth3.isen-ouest.fr/realms/ISEN/protocol/cas/login?service=x"))
            .mockResolvedValueOnce(response(keycloakPage()))
            .mockResolvedValueOnce(response(aurionHome("Camille MARTIN")));
        const session = new Session();
        await expect(session.login("cmartin", "s3cret")).resolves.toBe(true);
        expect(session.getUsername()).toBe("Camille MARTIN");
        expect(calls()[1][0]).toMatch(/\/protocol\/cas\/logout/);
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
