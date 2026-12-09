import PlanningApi from "./PlanningApi";
import {
    AurionRegistration,
    getJSFFormParams,
    getKeycloakError,
    getKeycloakLoginAction,
    getName,
    getProfileEmail,
    getProfileGender,
    getProfilePhotoSrc,
    getPromotionRegistrations,
    isInvalidCredentialsMessage,
    MENU_LABELS,
    isKeycloakLoginPage,
    isLoginResponse,
    resolveRedirectUrl,
    SIDEBAR_SUBMENUS,
    getSidebarMenuId,
    getSidebarMenuItems,
    getFormAction,
    getViewState,
    paramsToHashMap
} from "../utils/AurionUtils";
import NotesApi from "./NotesApi";
import {
    AbsencesReport,
    buildMultipartBody,
    buildUnavailabilityParams,
    getAddButton,
    getConsultButton,
    describePage,
    getFormErrors,
    getPageState,
    getPartialViewState,
    isUnavailabilityForm,
    isUnavailabilityReadPage,
    parseAbsences,
    parseUnavailabilities,
    parseUnavailabilityForm,
    readPartialResponse,
    resolveReason,
    Unavailability,
    UnavailabilityForm,
    UnavailabilityFormInfo,
    UnavailabilityValues,
    UploadFile
} from "../utils/AbsenceUtils";
import {
    buildEventParams,
    isEventList,
    parseEventForm,
    parseInternationalPeriods,
    type EventForm,
    type EventFormInfo,
    type EventValues,
    type InternationalPeriod
} from "../utils/InternationalUtils";
import {
    DEMO_INTERNATIONAL_FORM,
    generateDemoInternationalPeriods,
    DEMO_UNAVAILABILITY_FORM,
    generateDemoAbsences,
    generateDemoUnavailabilities
} from "../utils/demo";
import { Platform } from "react-native";
import type { ProfileGender } from "@/utils/avatar";
import { sendTauriCommand } from "@/utils/desktop";
import { fetch } from "expo/fetch";
import { bytesToBase64 } from "@/utils/base64";
import { AurionError, AurionFormError, AurionHttpError } from "./errors";

// Page du formulaire d'indisponibilité (adresse des envois une fois la page ouverte)
const UNAVAILABILITY_PAGE = "/faces/FormulaireIndisponibilite.xhtml";
// Mes expériences internationales : liste des périodes et formulaire de saisie
const INTERNATIONAL_LIST_PAGE = "/faces/ChoixEvenementDUnFormulaire.xhtml";
const INTERNATIONAL_FORM_PAGE = "/faces/FormulaireEvenement.xhtml";

export {
    AurionError,
    AurionFormError,
    AurionHttpError,
    getUserErrorMessage
} from "./errors";

// Suivi manuel des redirections (voir fetchText)
const MAX_REDIRECTS = 10;
// Déconnexion de l'authentification unique ISEN (Keycloak, protocole CAS)
const SSO_LOGOUT_URL =
    "https://auth3.isen-ouest.fr/realms/ISEN/protocol/cas/logout";
// Identifiants refusés par Keycloak (valeur interne, jamais une vraie page)
const KEYCLOAK_REFUSED = "\u0000keycloak-refused";
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export class Session {
    private baseURL: string = "https://web.isen-ouest.fr/webAurion";
    private defaultTimeoutMs = 15000;

    //Permet de sauvegarder le ViewState et le subMenuId pour les réutiliser dans les prochaines requêtes (optimisation)
    //Cela a pour but d'éviter d'effectuer 3 requêtes lorsque l'on refait la même demande (emploi du temps de la semaine suivante par exemple)
    private viewStateCache: string = "";
    private subMenuIdCache: string = "";

    // Nom et prénom de l'utilisateur
    private username: string = "";

    private demo_mode: boolean = false;

    // Reconnexion automatique quand la session WebAurion expire (identifiants
    // enregistrés, voir services/syncService.ts). Sans elle, l'erreur remonte.
    private reauthenticate: (() => Promise<boolean>) | null = null;
    // Connexion en cours : la page de connexion est alors la réponse attendue
    private loggingIn = false;
    // Erreur HTTP attendue (déconnexion SSO sans session) : pas de journal
    private quietHttpErrors = false;

    public setReauthenticator(reauthenticate: () => Promise<boolean>): void {
        this.reauthenticate = reauthenticate;
    }

    // File des navigations : WebAurion garde une seule page active par session,
    // deux navigations simultanées (synchro du planning et page Absences, par
    // exemple) se mélangent et échouent. Chaque lecture attend la précédente.
    // Les demandes de l'utilisateur (urgent) passent devant la synchro de fond.
    private pending: { urgent: boolean; start: () => void }[] = [];
    private busy = false;

    public exclusive<T>(
        task: () => Promise<T>,
        { urgent = false }: { urgent?: boolean } = {}
    ): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const entry = {
                urgent,
                start: () => {
                    this.runWithRelogin(task)
                        .then(resolve, reject)
                        .finally(() => {
                            this.busy = false;
                            this.next();
                        });
                }
            };
            if (urgent) {
                // Après les autres demandes urgentes, avant la synchro de fond
                const firstBackground = this.pending.findIndex(
                    (p) => !p.urgent
                );
                if (firstBackground === -1) this.pending.push(entry);
                else this.pending.splice(firstBackground, 0, entry);
            } else {
                this.pending.push(entry);
            }
            this.next();
        });
    }

    // Session expirée : reconnexion puis une seule nouvelle tentative.
    // Sans risque pour un envoi de formulaire : la page de connexion reçue
    // à la place prouve que WebAurion ne l'a pas traité.
    private async runWithRelogin<T>(task: () => Promise<T>): Promise<T> {
        try {
            return await task();
        } catch (error) {
            const expired =
                error instanceof AurionError && error.kind === "session";
            if (!expired || !this.reauthenticate || this.demo_mode) throw error;
            console.warn("Session WebAurion expirée : reconnexion");
            this.clearViewStateCache();
            let renewed = false;
            try {
                renewed = await this.reauthenticate();
            } catch (cause) {
                console.warn("Reconnexion WebAurion impossible :", cause);
            }
            if (!renewed) throw error;
            return task();
        }
    }

    private next() {
        if (this.busy) return;
        const entry = this.pending.shift();
        if (!entry) return;
        this.busy = true;
        entry.start();
    }

    constructor() {}

    private getBaseHeaders(): Record<string, string> {
        return {
            "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            Pragma: "no-cache",
            Expires: "0"
        };
    }

    // Chemin WebAurion ("/faces/...") ou adresse complète (formulaire Keycloak)
    private resolveUrl(url: string): string {
        return /^https?:\/\//.test(url) ? url : this.baseURL + url;
    }

    private async fetchText(
        url: string,
        init?: RequestInit,
        timeoutMs: number = this.defaultTimeoutMs
    ): Promise<string> {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeoutMs);
        // Mesure (développement) : durée de chaque requête, redirections comprises
        const startedAt = Date.now();
        try {
            let currentUrl = this.resolveUrl(url);
            let method = init?.method || "GET";
            let body = init?.body === null ? undefined : init?.body;
            let headers: Record<string, any> = {
                ...this.getBaseHeaders(),
                ...(init?.headers as any)
            };

            // Redirections suivies une à une : sur iOS, expo/fetch fige l'en-tête Cookie
            // de la première adresse, et les cookies posés pendant une redirection
            // (session WebAurion, identité ISEN) n'étaient jamais renvoyés.
            for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
                let res: Awaited<ReturnType<typeof fetch>>;
                try {
                    res = await fetch(currentUrl, {
                        method,
                        headers,
                        body,
                        // S'assurer que les cookies de session sont envoyés/stockés
                        credentials: "include",
                        redirect: "manual",
                        signal: controller.signal
                    });
                } catch (cause) {
                    throw controller.signal.aborted
                        ? new AurionError("timeout", `Timeout for ${url}`)
                        : new AurionError(
                              "network",
                              `Network error for ${url}: ${String(cause)}`
                          );
                }

                const location = res.headers?.get("location");
                if (REDIRECT_STATUSES.has(res.status) && location) {
                    await res.text().catch(() => "");
                    currentUrl = resolveRedirectUrl(location, currentUrl);
                    // 303, ou 301/302 après un POST : on continue en GET, sans corps
                    if (
                        res.status === 303 ||
                        ((res.status === 301 || res.status === 302) &&
                            method !== "GET")
                    ) {
                        method = "GET";
                        body = undefined;
                        const { "Content-Type": _contentType, ...rest } =
                            headers;
                        headers = rest;
                    }
                    continue;
                }

                const text = await res.text().catch((cause) => {
                    throw controller.signal.aborted
                        ? new AurionError("timeout", `Timeout for ${url}`)
                        : new AurionError(
                              "network",
                              `Network error for ${url}: ${String(cause)}`
                          );
                });
                // En cas d'erreur HTTP : le corps (page HTML) ne va qu'aux journaux
                if (!res.ok) {
                    const err = new AurionHttpError(res.status, url, text);
                    if (!this.quietHttpErrors) {
                        console.warn(err.message, text.slice(0, 256));
                    }
                    throw err;
                }
                // Page de connexion à la place des données : session expirée
                if (!this.loggingIn && isLoginResponse(currentUrl, text)) {
                    throw new AurionError(
                        "session",
                        `Session expired for ${url}`
                    );
                }
                if (__DEV__) {
                    console.log(
                        `[WebAurion] ${init?.method || "GET"} ${url.replace(/^https?:\/\/[^/]+/, "").split("?")[0]} : ${
                            Date.now() - startedAt
                        } ms${hop > 0 ? ` (${hop} redirection${hop > 1 ? "s" : ""})` : ""}`
                    );
                }
                return text as unknown as string;
            }
            throw new AurionError(
                "unexpected",
                `Trop de redirections pour ${url}`
            );
        } finally {
            clearTimeout(id);
        }
    }

    /**
     * Authentifie un utilisateur avec un nom d'utilisateur et un mot de passe.
     *
     * @param {string} username - Le nom d'utilisateur de l'utilisateur.
     * @param {string} password - Le mot de passe de l'utilisateur.
     * @returns {Promise<Session>} Une promesse qui se résout avec une instance de Session si l'authentification réussit.
     * @throws {Error} Si l'authentification échoue.
     */
    public async login(username: string, password: string): Promise<boolean> {
        //Mode de démo
        if (username === "demo" && password === "demo") {
            this.demo_mode = true;
            this.username = "Demo User";
            console.log(`Logged in as ${this.username}`);
            return true;
        }

        this.loggingIn = true;
        try {
            return await this.loginSteps(username, password);
        } finally {
            this.loggingIn = false;
        }
    }

    private async loginSteps(
        username: string,
        password: string
    ): Promise<boolean> {
        //Les paramètres nécessaires pour effectuer une requête POST
        const params = new URLSearchParams();
        // Espaces parasites (clavier, autoremplissage) : refusés par le serveur
        params.append("username", username.trim());
        params.append("password", password);

        // 1. Authentification unique ISEN d'abord (Keycloak) : WebAurion y renvoie
        //    depuis sa page d'accueil. Seule voie qui ouvre une session SSO
        //    « Se souvenir de moi », réutilisable plus tard sans mot de passe.
        let page = await this.sendGET<string>("/");
        if (!isKeycloakLoginPage(page) && getName(page)) {
            // Session SSO encore ouverte (compte inconnu) : on la ferme pour se
            // connecter avec les identifiants saisis, jamais avec ceux d'un autre
            await this.logoutSso();
            page = await this.sendGET<string>("/");
        }
        if (isKeycloakLoginPage(page)) {
            page = await this.submitKeycloakForm(page, params);
        } else {
            // 2. Secours : formulaire de WebAurion (faces/Login.xhtml → POST /login),
            //    comme un navigateur. Il répond "Login ou mot de passe invalide".
            await this.sendGET<string>("/faces/Login.xhtml");
            page = await this.sendPOST<string>(`/login`, params);
            if (
                page.includes("Login or password invalid") ||
                page.includes("Login ou mot de passe invalide")
            ) {
                return false;
            }
            // WebAurion peut lui aussi renvoyer vers l'authentification ISEN
            if (isKeycloakLoginPage(page)) {
                page = await this.submitKeycloakForm(page, params);
            }
        }
        if (page === KEYCLOAK_REFUSED) return false;

        // 3. Vérification stricte : sans le nom de l'utilisateur, la page n'est pas WebAurion
        const name = getName(page);
        if (!name) {
            throw new AurionError(
                "unexpected",
                "Connexion ISEN : page inattendue après l'authentification",
                "La connexion à WebAurion n'a pas abouti. Réessayez plus tard."
            );
        }
        this.username = name;
        console.log(`Logged in as ${this.username}`);
        // On repart sur un ViewState propre après login
        this.clearViewStateCache();
        return true;
    }

    // Envoie le formulaire Keycloak de l'ISEN (identifiants + « Se souvenir de
    // moi ») et renvoie la page WebAurion obtenue, ou KEYCLOAK_REFUSED si
    // l'ISEN refuse les identifiants
    private async submitKeycloakForm(
        page: string,
        credentials: URLSearchParams
    ): Promise<string> {
        const action = getKeycloakLoginAction(page);
        if (!action) {
            throw new AurionError(
                "unexpected",
                "Formulaire de connexion ISEN introuvable",
                "La page de connexion ISEN est introuvable. Réessayez plus tard."
            );
        }
        const params = new URLSearchParams(credentials);
        params.append("credentialId", "");
        // « Se souvenir de moi » : session SSO durable, qui permet de rouvrir
        // WebAurion plus tard sans renvoyer le mot de passe (resumeSso)
        params.append("rememberMe", "on");
        const result = await this.sendPOST<string>(action, params);
        // Toujours sur le formulaire : Keycloak a refusé la connexion
        if (isKeycloakLoginPage(result)) {
            const message = getKeycloakError(result);
            console.warn(
                "Connexion refusée par l'ISEN :",
                message ?? "aucun message"
            );
            // Autre motif que les identifiants (délai expiré, compte bloqué...) :
            // on remonte le message exact de l'ISEN au lieu de "mot de passe incorrect"
            if (message && !isInvalidCredentialsMessage(message)) {
                throw new AurionError("rejected", message, message);
            }
            return KEYCLOAK_REFUSED;
        }
        return result;
    }

    /**
     * Rouvre une session WebAurion sans mot de passe, grâce à la session SSO de
     * l'ISEN (cookie Keycloak « Se souvenir de moi ») : comme un navigateur,
     * WebAurion renvoie vers l'ISEN, qui renvoie aussitôt vers WebAurion.
     * false si la session SSO a expiré (formulaire de connexion affiché) ou
     * si l'ISEN est injoignable.
     */
    public async resumeSso(): Promise<boolean> {
        if (this.demo_mode) return true;
        this.loggingIn = true;
        try {
            const page = await this.sendGET<string>("/");
            if (isKeycloakLoginPage(page)) return false;
            const name = getName(page);
            if (!name) return false;
            this.username = name;
            this.clearViewStateCache();
            console.log(`Session WebAurion rouverte par SSO (${name})`);
            return true;
        } catch (error) {
            console.warn("Reprise de la session SSO impossible :", error);
            return false;
        } finally {
            this.loggingIn = false;
        }
    }

    /**
     * Ferme la session SSO de l'ISEN sur ce téléphone (déconnexion, ou avant une
     * connexion manuelle) : le compte suivant ne peut jamais hériter du précédent.
     * Sans effet hors ligne ou sans session.
     */
    public async logoutSso(): Promise<void> {
        if (this.demo_mode) return;
        // Peut être appelée pendant une connexion : on rétablit l'état d'avant
        const wasLoggingIn = this.loggingIn;
        this.loggingIn = true;
        this.quietHttpErrors = true;
        try {
            await this.sendGET<string>(SSO_LOGOUT_URL);
        } catch {
            // 400 sans session SSO, ou hors ligne : rien à fermer
        } finally {
            this.loggingIn = wasLoggingIn;
            this.quietHttpErrors = false;
        }
    }

    //On retourne le nom de l'utilisateur
    public getUsername(): string {
        return this.username;
    }

    // API pour le calendrier
    public getPlanningApi(): PlanningApi {
        return new PlanningApi(this);
    }
    // API pour les notes
    public getNotesApi(): NotesApi {
        return new NotesApi(this);
    }

    // (1ère phase) Besoin de simuler le clic sur la sidebar pour obtenir le ViewState nécessaire aux fonctionnements des reqûetes
    public sendSidebarRequest(
        subMenuId: string,
        viewState: string,
        commandId = "j_idt46"
    ): Promise<string> {
        return new Promise<string>(async (resolve, reject) => {
            try {
                const params = getJSFFormParams(
                    commandId,
                    "sidebar",
                    viewState
                );
                // On ajoute l'ID du sous-menu qui correspond à la rubrique chosie (Scolarité, mon compte, divers, ...)
                params.append(
                    "webscolaapp.Sidebar.ID_SUBMENU",
                    `submenu_${subMenuId}`
                );
                // On envoie la requête POST
                const response = await this.sendPOST<string>(
                    `/faces/Planning.xhtml`,
                    params
                );
                resolve(response);
            } catch (err) {
                reject(err);
            }
        });
    }

    // (2ème phase) Simulation du sous menu de la side bar pour obtenir le ViewState nécessaire aux fonctionnements des requêtes
    // Cette fonction retourne un second ViewState qui sera utilisé pour effectuer les prochaines requêtes POST
    // Ouvre un sous-menu de la barre latérale et renvoie la page de destination
    public sendSidebarSubmenuPage(
        subMenuId: string,
        viewState: string
    ): Promise<string> {
        const params = new URLSearchParams();
        // On ajoute les paramètres nécessaires pour effectuer une requête POST
        params.append("form", "form");
        params.append("javax.faces.ViewState", viewState);
        params.append("form:sidebar", "form:sidebar");
        params.append("form:sidebar_menuid", subMenuId);
        return this.sendPOST<string>(`/faces/Planning.xhtml`, params);
    }

    public sendSidebarSubmenuRequest(
        subMenuId: string,
        viewState: string
    ): Promise<string> {
        return new Promise<string>(async (resolve, reject) => {
            try {
                const response = await this.sendSidebarSubmenuPage(
                    subMenuId,
                    viewState
                );
                const secondViewState = getViewState(response);
                if (secondViewState) {
                    resolve(secondViewState);
                } else {
                    reject(new Error("Viewstate not found"));
                }
            } catch (err) {
                reject(err);
            }
        });
    }

    // Récupération du ViewState pour effectuer les différentes requêtes
    public getViewState(
        subMenuLabels: string | readonly string[]
    ): Promise<string> {
        // Libellés français et anglais du menu (voir MENU_LABELS)
        const subMenuName =
            typeof subMenuLabels === "string"
                ? subMenuLabels
                : subMenuLabels.join(" | ");
        return new Promise<string>(async (resolve, reject) => {
            //On optimise l'accès au ViewState
            if (this.viewStateCache && this.subMenuIdCache === subMenuName) {
                return resolve(this.viewStateCache);
            }
            try {
                const schedulePage = await this.sendGET<string>(
                    "/faces/Planning.xhtml"
                );
                let viewState = getViewState(schedulePage);
                if (viewState) {
                    // Ici 291906 correspond au menu 'Scolarité' dans la sidebar
                    // Requête utile pour intialiser le ViewState (obligatoire pour effectuer une requête)
                    const sidebarResponse = await this.sendSidebarRequest(
                        SIDEBAR_SUBMENUS.schooling,
                        viewState
                    );

                    // On récupère le sidebar_menuid correspondant au sous-menu demandé
                    const subMenuId = getSidebarMenuId(
                        sidebarResponse,
                        subMenuLabels
                    );
                    // Vérification de l'existence du subMenuId
                    if (!subMenuId) {
                        return reject(
                            new Error(
                                "Sidebar menu ID not found, subMenuName: " +
                                    subMenuName
                            )
                        );
                    }
                    // On récupère le ViewState pour effectuer la prochaine requête
                    viewState = await this.sendSidebarSubmenuRequest(
                        subMenuId,
                        viewState
                    );
                    if (viewState) {
                        this.viewStateCache = viewState;
                        this.subMenuIdCache = subMenuName;
                        return resolve(viewState);
                    }
                }
                return reject(
                    new Error(
                        "Viewstate not found, subMenuName: " + subMenuName
                    )
                );
            } catch (error) {
                reject(
                    new Error(
                        "Viewstate not found, subMenuName: " + subMenuName
                    )
                );
            }
        });
    }

    //Permet de vider le cache du ViewState et du subMenuId (si besoin)
    public clearViewStateCache(): void {
        this.viewStateCache = "";
        this.subMenuIdCache = "";
    }

    //Le mode démo permet de tester l'application avec des données fictives
    // Photo et email de la page "Mes informations personnelles" (Mon compte).
    // Seules ces deux informations sont lues ; le reste de la fiche est ignoré.
    public fetchPersonalInfo(): Promise<{
        photo?: string;
        email?: string;
        gender?: ProfileGender;
    }> {
        return this.exclusive(() => this.loadPersonalInfo());
    }

    private async loadPersonalInfo(): Promise<{
        photo?: string;
        email?: string;
        gender?: ProfileGender;
    }> {
        if (this.demo_mode || Platform.OS === "web") return {};
        try {
            const entryPage = await this.sendGET<string>(
                "/faces/Planning.xhtml"
            );
            const viewState = getViewState(entryPage);
            if (!viewState) throw new Error("Viewstate not found (profil)");

            // Rubrique "Mon compte / My account", puis "Mes informations personnelles"
            const sidebar = await this.sendSidebarRequest(
                SIDEBAR_SUBMENUS.account,
                viewState
            );
            // Par libellé (français ou anglais), sinon première entrée de "Mon compte"
            // (c'est "Mes informations personnelles" dans WebAurion ISEN Ouest)
            const items = getSidebarMenuItems(sidebar);
            const subMenuId =
                getSidebarMenuId(sidebar, MENU_LABELS.personalInfo) ??
                items[0]?.id;
            if (!subMenuId) {
                throw new Error(
                    "Sidebar menu ID not found, subMenuName: profil (menus reçus : " +
                        (items.map((item) => item.label).join(", ") ||
                            "aucun") +
                        ")"
                );
            }
            const page = await this.sendSidebarSubmenuPage(
                subMenuId,
                viewState
            );

            const src = getProfilePhotoSrc(page);
            const photo = src
                ? await this.fetchImageDataUri(
                      resolveRedirectUrl(
                          src,
                          `${this.baseURL}/faces/TeacherPage.xhtml`
                      )
                  )
                : undefined;
            return {
                photo,
                email: getProfileEmail(page) ?? undefined,
                // "unknown" : cherchée mais absente (évite de relire la page pour rien)
                gender: getProfileGender(page) ?? "unknown"
            };
        } finally {
            // La navigation a changé la page côté serveur : notes et planning repartent de zéro
            this.clearViewStateCache();
        }
    }

    // Ouvre la page d'un élément du menu d'une rubrique (labels FR/EN acceptés)
    //
    // Avec `expect` (reconnaît la page attendue), on tente d'abord le raccourci :
    // si la page de départ (`from`, sinon le planning) contient déjà le lien du
    // menu, un seul envoi suffit au lieu de trois. Sinon, chemin complet.
    private async openSidebarPage(
        rubric: keyof typeof SIDEBAR_SUBMENUS,
        labels: readonly string[],
        {
            from,
            expect
        }: { from?: string; expect?: (page: string) => boolean } = {}
    ): Promise<string> {
        const submitMenu = (
            page: string,
            menuId: string,
            viewState: string
        ) => {
            const params = new URLSearchParams(getPageState(page).hidden);
            params.set("form", "form");
            params.set("javax.faces.ViewState", viewState);
            params.set("form:sidebar", "form:sidebar");
            params.set("form:sidebar_menuid", menuId);
            return this.sendPOST<string>(
                getFormAction(page) ?? "/faces/Planning.xhtml",
                params
            );
        };

        const direct = async (page: string) => {
            const menuId = getSidebarMenuId(page, labels);
            const viewState = getViewState(page);
            if (!expect || !menuId || !viewState) return null;
            const result = await submitMenu(page, menuId, viewState);
            return expect(result) ? result : null;
        };
        if (from && expect) {
            const result = await direct(from);
            if (result) return result;
        }

        let entryPage = await this.sendGET<string>("/faces/Planning.xhtml");
        if (expect && getSidebarMenuId(entryPage, labels)) {
            const result = await direct(entryPage);
            if (result) return result;
            // Le POST a pu changer la vue active. Repartir du planning.
            entryPage = await this.sendGET<string>("/faces/Planning.xhtml");
        }
        const viewState = getViewState(entryPage);
        if (!viewState) throw new Error("Viewstate not found (menu)");

        const commandId = entryPage.match(
            /chargerSousMenu\s*=\s*function\s*\([^)]*\)\s*\{\s*PrimeFaces\.ab\(\{s:["']form:([^"']+)["']/
        )?.[1];
        const sidebar = await this.sendSidebarRequest(
            SIDEBAR_SUBMENUS[rubric],
            viewState,
            commandId
        );
        const sidebarHtml = readPartialResponse(sidebar).html;
        const subMenuId = getSidebarMenuId(sidebarHtml, labels);
        if (!subMenuId) {
            throw new Error(
                "Sidebar menu ID not found (menus reçus : " +
                    (getSidebarMenuItems(sidebarHtml)
                        .map((item) => item.label)
                        .join(", ") || "aucun") +
                    ")"
            );
        }
        return submitMenu(
            entryPage,
            subMenuId,
            getPartialViewState(sidebar) ?? viewState
        );
    }

    // Inscriptions PROMOTION de l'année en cours (Scolarité) : source officielle
    // de la promo et du campus de l'étudiant. [] si la page n'est pas accessible.
    public fetchRegistrations(): Promise<AurionRegistration[]> {
        return this.exclusive(() => this.loadRegistrations());
    }

    private async loadRegistrations(): Promise<AurionRegistration[]> {
        if (this.demo_mode || Platform.OS === "web") return [];
        try {
            const page = await this.openSidebarPage(
                "schooling",
                MENU_LABELS.registrations
            );
            return getPromotionRegistrations(page);
        } finally {
            // La navigation a changé la page côté serveur : notes et planning repartent de zéro
            this.clearViewStateCache();
        }
    }

    // Absences relevées par l'ISEN (Scolarité > Mes absences)
    public fetchAbsences({ urgent = false } = {}): Promise<AbsencesReport> {
        return this.exclusive(() => this.loadAbsences(), { urgent });
    }

    private async loadAbsences(): Promise<AbsencesReport> {
        if (this.demo_mode) return generateDemoAbsences();
        try {
            return parseAbsences(await this.openAbsencesPage());
        } finally {
            this.clearViewStateCache();
        }
    }

    private openAbsencesPage(): Promise<string> {
        return this.openSidebarPage("schooling", MENU_LABELS.absences, {
            expect: (page) => /MesAbsences/.test(getFormAction(page) ?? "")
        });
    }

    private openUnavailabilityPage(
        from?: string,
        forEntry = false
    ): Promise<string> {
        return this.openSidebarPage("schooling", MENU_LABELS.unavailability, {
            from,
            expect: (page) =>
                forEntry
                    ? // Liste comprise : on y clique sur « Consulter » sans
                      // refaire tout le chemin depuis le planning
                      isUnavailabilityForm(page) ||
                      isUnavailabilityReadPage(page) ||
                      getConsultButton(page) !== null
                    : getFormAction(page) === UNAVAILABILITY_PAGE ||
                      isUnavailabilityReadPage(page) ||
                      isEventList(page)
        });
    }

    // Absences puis déclarations d'indisponibilité, en enchaînant d'une page à
    // l'autre (environ 3 allers-retours au lieu de 6). unavailabilities vaut
    // undefined si seule cette seconde lecture a échoué.
    public fetchAbsencesOverview({ urgent = false } = {}): Promise<{
        report: AbsencesReport;
        unavailabilities: Unavailability[] | undefined;
    }> {
        return this.exclusive(
            async () => {
                if (this.demo_mode) {
                    return {
                        report: generateDemoAbsences(),
                        unavailabilities: generateDemoUnavailabilities()
                    };
                }
                try {
                    const absencesPage = await this.openAbsencesPage();
                    const report = parseAbsences(absencesPage);
                    let unavailabilities: Unavailability[] | undefined;
                    try {
                        unavailabilities = parseUnavailabilities(
                            await this.openUnavailabilityPage(absencesPage)
                        );
                    } catch (error) {
                        console.warn("Failed to update unavailability:", error);
                    }
                    return { report, unavailabilities };
                } finally {
                    this.clearViewStateCache();
                }
            },
            { urgent }
        );
    }

    // Ouvre un formulaire de déclaration vierge (clic sur « Ajouter » si besoin)
    private async openUnavailabilityForm(): Promise<UnavailabilityForm> {
        let page = await this.openUnavailabilityPage(undefined, true);
        const opened = (html: string) =>
            isUnavailabilityForm(html) || isUnavailabilityReadPage(html);
        // Liste « Mes indisponibilités » (dès qu'il y a plusieurs déclarations) :
        // son « Ajouter » fait échouer WebAurion (IndexOutOfBoundsException).
        // On ouvre la fiche d'une déclaration (« Consulter »), dont le bouton
        // « Ajouter » donne un formulaire vierge, comme sur le site.
        const consult = async (list: string): Promise<string | null> => {
            const consultButton = getConsultButton(list);
            const { viewState, hidden } = getPageState(list);
            if (!consultButton || !viewState) return null;
            const params = new URLSearchParams(hidden);
            params.set(consultButton, consultButton);
            params.set("javax.faces.ViewState", viewState);
            const result = await this.sendPOST<string>(
                getFormAction(list) ?? UNAVAILABILITY_PAGE,
                params
            );
            if (!opened(result)) {
                console.warn(
                    `« ${consultButton} » n'a pas ouvert de fiche. Page reçue :\n  ` +
                        describePage(result)
                );
            }
            return result;
        };
        if (!opened(page)) {
            const menuPage = page;
            // 1. La liste ouverte par le menu
            page = (await consult(menuPage)) ?? menuPage;
            // 2. Sinon, la page rechargée (son état courant)
            if (!opened(page)) {
                const reloaded =
                    await this.sendGET<string>(UNAVAILABILITY_PAGE);
                page = opened(reloaded)
                    ? reloaded
                    : ((await consult(reloaded)) ?? reloaded);
                if (!opened(page)) {
                    console.warn(
                        "Fiche « Mes indisponibilités » introuvable.\nPage du menu :\n  " +
                            describePage(menuPage) +
                            "\nPage rechargée :\n  " +
                            describePage(reloaded)
                    );
                }
            }
        }
        const addButton = isUnavailabilityReadPage(page)
            ? getAddButton(page)
            : null;
        if (addButton) {
            const { viewState, hidden } = getPageState(page);
            if (!viewState) {
                throw new AurionError(
                    "unexpected",
                    "Missing ViewState on unavailability page",
                    "WebAurion a renvoyé un formulaire incomplet. Réessayez plus tard."
                );
            }
            const params = new URLSearchParams(hidden);
            params.set(addButton, addButton);
            params.set("javax.faces.ViewState", viewState);
            page = await this.clickAjax(addButton, params);
            const errors = getFormErrors(page);
            if (errors.length) throw new AurionFormError(errors);
            if (!isUnavailabilityForm(page)) {
                page = await this.sendGET<string>(UNAVAILABILITY_PAGE);
            }
        }
        const form = parseUnavailabilityForm(page);
        if (!form) {
            throw new AurionError(
                "unexpected",
                isUnavailabilityReadPage(page)
                    ? "WebAurion a renvoyé le formulaire en lecture"
                    : isUnavailabilityForm(page)
                      ? "WebAurion a renvoyé un formulaire sans les champs attendus"
                      : "WebAurion n'a pas renvoyé de formulaire après navigation et rechargement",
                "WebAurion n’a pas ouvert le formulaire de saisie. Ouvrez « Mes indisponibilités » dans WebAurion pour vérifier si vous pouvez y ajouter votre justificatif."
            );
        }
        return form;
    }

    // Clic AJAX PrimeFaces sur un bouton ; renvoie la page obtenue (redirection suivie)
    private async clickAjax(
        button: string,
        formParams: URLSearchParams,
        render?: string,
        page: string = UNAVAILABILITY_PAGE
    ): Promise<string> {
        // Mêmes paramètres que PrimeFaces.ab({s, u}) : tout le formulaire est
        // traité, seule la zone « u » est rendue (rien si le bouton n'en a pas)
        const params = new URLSearchParams(formParams);
        params.append("javax.faces.partial.ajax", "true");
        params.append("javax.faces.source", button);
        params.append("javax.faces.partial.execute", "@all");
        if (render) params.append("javax.faces.partial.render", render);
        const response = await this.fetchText(page, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Faces-Request": "partial/ajax",
                "X-Requested-With": "XMLHttpRequest"
            },
            body: params.toString()
        });
        const { redirect, error, html } = readPartialResponse(response);
        if (error) {
            throw new AurionError("server", `JSF error on ${button}: ${error}`);
        }
        if (redirect) {
            return this.sendGET<string>(
                resolveRedirectUrl(redirect, `${this.baseURL}${page}`).replace(
                    this.baseURL,
                    ""
                )
            );
        }
        return html;
    }

    // Motifs, champs obligatoires et aides du formulaire (lus sur un formulaire vierge, rien n'est envoyé)
    public fetchUnavailabilityFormInfo({
        urgent = true
    } = {}): Promise<UnavailabilityFormInfo> {
        return this.exclusive(() => this.loadUnavailabilityFormInfo(), {
            urgent
        });
    }

    private async loadUnavailabilityFormInfo(): Promise<UnavailabilityFormInfo> {
        if (this.demo_mode) return DEMO_UNAVAILABILITY_FORM;
        try {
            const {
                reasonOptions,
                defaultReason,
                required,
                description,
                proofDescription,
                evaluationField
            } = await this.openUnavailabilityForm();
            return {
                reasonOptions,
                defaultReason,
                required,
                description,
                proofDescription,
                evaluationLabel: evaluationField?.label ?? null
            };
        } finally {
            this.clearViewStateCache();
        }
    }

    // Envoie le justificatif (envoi de fichier PrimeFaces, en multipart) ; renvoie le ViewState à jour
    private async uploadProof(
        form: Pick<UnavailabilityForm, "upload" | "hidden" | "viewState">,
        file: UploadFile,
        page: string = UNAVAILABILITY_PAGE
    ): Promise<string> {
        const upload = form.upload;
        if (!upload) {
            throw new AurionError(
                "rejected",
                "Upload component not found",
                "WebAurion n'accepte pas de justificatif ici."
            );
        }
        const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
        if (
            upload.extensions.length &&
            !upload.extensions.includes(extension)
        ) {
            throw new AurionFormError([
                `Format refusé par WebAurion. Formats acceptés : ${upload.extensions.join(", ")}.`
            ]);
        }
        const { body, contentType } = buildMultipartBody(
            [
                ...form.hidden,
                ["javax.faces.partial.ajax", "true"],
                ["javax.faces.source", upload.componentId],
                ["javax.faces.partial.execute", upload.componentId],
                ["javax.faces.partial.render", upload.componentId],
                ["javax.faces.ViewState", form.viewState]
            ],
            { field: upload.inputName, ...file }
        );
        const response = await this.fetchText(
            page,
            {
                method: "POST",
                headers: {
                    "Content-Type": contentType,
                    "Faces-Request": "partial/ajax",
                    "X-Requested-With": "XMLHttpRequest"
                },
                body: body as unknown as BodyInit
            },
            60000
        );
        const errors = getFormErrors(response);
        if (errors.length) throw new AurionFormError(errors);
        return getPartialViewState(response) ?? form.viewState;
    }

    // Déclare une indisponibilité (avec justificatif facultatif), comme le formulaire WebAurion
    public submitUnavailability(
        values: UnavailabilityValues,
        proof?: UploadFile
    ): Promise<void> {
        return this.exclusive(() => this.sendUnavailability(values, proof), {
            urgent: true
        });
    }

    private async sendUnavailability(
        values: UnavailabilityValues,
        proof?: UploadFile
    ): Promise<void> {
        if (this.demo_mode) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            return;
        }
        if (proof && Platform.OS === "web") {
            throw new AurionError(
                "rejected",
                "Proof upload unsupported on web",
                "L'envoi de justificatif n'est pas disponible sur ordinateur."
            );
        }
        try {
            const form = await this.openUnavailabilityForm();
            const viewState = proof
                ? await this.uploadProof(form, proof)
                : form.viewState;
            // « Validate » comme le site : clic AJAX PrimeFaces (le bouton
            // n'est pas prévu pour un envoi classique)
            const page = await this.clickAjax(
                form.validateButton,
                buildUnavailabilityParams(
                    { ...form, viewState },
                    // Motif par défaut du formulaire si l'app n'a pas pu lire la liste
                    { ...values, reason: resolveReason(form, values.reason) }
                ),
                // Zone mise à jour par « Validate » sur le site
                "form:Center"
            );
            const errors = getFormErrors(page);
            if (errors.length) throw new AurionFormError(errors);
            // Toujours en saisie sans message, ou réponse vide :
            // l'enregistrement n'est pas confirmé
            if (!page.trim() || isUnavailabilityForm(page)) {
                throw new AurionError(
                    "unexpected",
                    "Unavailability not confirmed",
                    "WebAurion n'a pas confirmé l'enregistrement. Vérifiez sur WebAurion avant de réessayer."
                );
            }
        } finally {
            this.clearViewStateCache();
        }
    }

    // ─── Mes expériences internationales (périodes FISE) ───────────────────

    // Périodes déclarées (liste « Mes périodes FISE »)
    public fetchInternationalPeriods({ urgent = false } = {}): Promise<
        InternationalPeriod[]
    > {
        return this.exclusive(
            async () => {
                if (this.demo_mode) return generateDemoInternationalPeriods();
                try {
                    const page = await this.openSidebarPage(
                        "international",
                        MENU_LABELS.internationalPeriods,
                        {
                            expect: (html) =>
                                getFormAction(html) ===
                                    INTERNATIONAL_LIST_PAGE && isEventList(html)
                        }
                    );
                    if (!isEventList(page)) {
                        throw new AurionError(
                            "unexpected",
                            "International periods list not found",
                            "La liste de vos périodes à l'international est introuvable sur WebAurion."
                        );
                    }
                    return parseInternationalPeriods(page);
                } finally {
                    this.clearViewStateCache();
                }
            },
            { urgent }
        );
    }

    // Formulaire vierge « Saisir une période FISE »
    private async openInternationalForm(): Promise<EventForm> {
        const page = await this.openSidebarPage(
            "international",
            MENU_LABELS.internationalForm,
            {
                expect: (html) =>
                    getFormAction(html) === INTERNATIONAL_FORM_PAGE &&
                    isUnavailabilityForm(html)
            }
        );
        const form = parseEventForm(page);
        if (!form) {
            console.warn(
                "Formulaire de période FISE introuvable. Page reçue :\n  " +
                    describePage(page)
            );
            throw new AurionError(
                "unexpected",
                "International form not found",
                "Le formulaire « Saisir une période FISE » est introuvable sur WebAurion."
            );
        }
        return form;
    }

    // Champs du formulaire (lus sur un formulaire vierge, rien n'est envoyé)
    public fetchInternationalFormInfo({
        urgent = true
    } = {}): Promise<EventFormInfo> {
        return this.exclusive(
            async () => {
                if (this.demo_mode) return DEMO_INTERNATIONAL_FORM;
                try {
                    const { fields, proofLabel, upload } =
                        await this.openInternationalForm();
                    return { fields, proofLabel, acceptsProof: !!upload };
                } finally {
                    this.clearViewStateCache();
                }
            },
            { urgent }
        );
    }

    // Déclare une période à l'international (justificatif facultatif)
    public submitInternationalPeriod(
        values: EventValues,
        proof?: UploadFile
    ): Promise<void> {
        return this.exclusive(
            async () => {
                if (this.demo_mode) {
                    await new Promise((resolve) => setTimeout(resolve, 800));
                    return;
                }
                if (proof && Platform.OS === "web") {
                    throw new AurionError(
                        "rejected",
                        "Proof upload unsupported on web",
                        "L'envoi de justificatif n'est pas disponible sur ordinateur."
                    );
                }
                try {
                    const form = await this.openInternationalForm();
                    const viewState = proof
                        ? await this.uploadProof(
                              form,
                              proof,
                              INTERNATIONAL_FORM_PAGE
                          )
                        : form.viewState;
                    // « Valider ma saisie » comme le site : clic AJAX PrimeFaces
                    const page = await this.clickAjax(
                        form.validateButton,
                        buildEventParams({ ...form, viewState }, values),
                        "form:Center",
                        INTERNATIONAL_FORM_PAGE
                    );
                    const errors = getFormErrors(page);
                    if (errors.length) throw new AurionFormError(errors);
                    if (!page.trim() || isUnavailabilityForm(page)) {
                        throw new AurionError(
                            "unexpected",
                            "International period not confirmed",
                            "WebAurion n'a pas confirmé l'enregistrement. Vérifiez sur WebAurion avant de réessayer."
                        );
                    }
                } finally {
                    this.clearViewStateCache();
                }
            },
            { urgent: true }
        );
    }

    // Télécharge une image avec la session et la renvoie en data URI (affichable hors ligne)
    private async fetchImageDataUri(url: string): Promise<string | undefined> {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), this.defaultTimeoutMs);
        try {
            const res = await fetch(url, {
                method: "GET",
                headers: { ...this.getBaseHeaders(), Accept: "image/*" },
                credentials: "include",
                redirect: "manual",
                signal: controller.signal
            });
            const type = res.headers?.get("content-type")?.split(";")[0].trim();
            // Une redirection ou une page HTML signifie que la session n'est pas valide
            if (!res.ok || !type?.startsWith("image/")) return undefined;
            const bytes = new Uint8Array(await res.arrayBuffer());
            return `data:${type};base64,${bytesToBase64(bytes)}`;
        } finally {
            clearTimeout(id);
        }
    }

    public isDemo(): boolean {
        return this.demo_mode;
    }

    public sendGET<T>(url: string): Promise<T> {
        if (Platform.OS === "web") {
            // On utilise la fonction pour envoyer la requête GET à travers Rust si on est sur l'application de bureau
            return sendTauriCommand("send_get", {
                url: this.resolveUrl(url)
            }).then((response) => response);
        }
        // On ajoute un cache buster pour éviter les problèmes de cache
        return this.fetchText(
            url + `${url.includes("?") ? "&" : "?"}cb=${Date.now()}`,
            {
                method: "GET"
            }
        ).then((text) => text as unknown as T);
    }

    public sendPOST<T>(url: string, data: URLSearchParams): Promise<T> {
        if (Platform.OS === "web") {
            // On utilise la fonction pour envoyer la requête POST à travers Rust si on est sur l'application de bureau
            return sendTauriCommand("send_post", {
                url: this.resolveUrl(url),
                params: paramsToHashMap(data)
            }).then((response) => response);
        }
        return this.fetchText(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },
            body: data.toString()
        }).then((text) => text as unknown as T);
    }
}

export default Session;
