import PlanningApi from "./PlanningApi";
import {
    getJSFFormParams,
    getName,
    getJSFUpdateHtml,
    getProfilePhotoPath,
    getResponseViewState,
    getSidebarSectionId,
    getSidebarMenuId,
    getViewState,
    paramsToHashMap
} from "../utils/AurionUtils";
import NotesApi from "./NotesApi";
import { Platform } from "react-native";
import { isTauri, sendTauriCommand } from "@/utils/desktop";
import { fetch } from "expo/fetch";

export class Session {
    private baseURL: string =
        Platform.OS === "web" && !isTauri()
            ? "/webAurion"
            : "https://web.isen-ouest.fr/webAurion";
    private defaultTimeoutMs = 15000;

    //Permet de sauvegarder le ViewState et le subMenuId pour les réutiliser dans les prochaines requêtes (optimisation)
    //Cela a pour but d'éviter d'effectuer 3 requêtes lorsque l'on refait la même demande (emploi du temps de la semaine suivante par exemple)
    private viewStateCache: string = "";
    private subMenuIdCache: string = "";

    // Nom et prénom de l'utilisateur
    private username: string = "";

    private demo_mode: boolean = false;
    private profilePhoto: string | null | undefined;

    private transaction: Promise<void> = Promise.resolve();

    constructor() {}

    // JSF stores the selected page in the session: planning and notes must not overlap.
    public runExclusive<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.transaction.then(operation, operation);
        this.transaction = result.then(
            () => undefined,
            () => undefined
        );
        return result;
    }

    private getBaseHeaders(): Record<string, string> {
        return {
            "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Cache-Control": "no-cache, no-store, must-revalidate",
            Pragma: "no-cache",
            Expires: "0"
        };
    }

    private async fetchText(
        url: string,
        init?: RequestInit,
        timeoutMs: number = this.defaultTimeoutMs
    ): Promise<string> {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const fullUrl = this.baseURL + url;
            const mergedHeaders: Record<string, any> = {
                ...this.getBaseHeaders(),
                ...(init?.headers as any)
            };

            const res = await fetch(fullUrl, {
                method: init?.method || "GET",
                headers: mergedHeaders,
                body: init?.body === null ? undefined : init?.body,
                // S'assurer que les cookies de session sont envoyés/stockés
                credentials: "include",
                signal: controller.signal
            });
            const text = await res.text();
            if (
                this.username &&
                !this.demo_mode &&
                ([401, 403].includes(res.status) ||
                    /<input[^>]*type=["']password["']/i.test(text) ||
                    /<redirect[^>]*url=["'][^"']*Login/i.test(text) ||
                    (/<html[\s>]/i.test(text) &&
                        /Se connecter/i.test(text) &&
                        !getName(text).trim()))
            ) {
                if (Platform.OS === "web" && typeof window !== "undefined") {
                    window.dispatchEvent(new Event("studysen:session-expired"));
                }
                throw new Error(
                    "Votre session WebAurion a expiré. Reconnectez-vous."
                );
            }
            // En cas d'erreur HTTP
            if (!res.ok) {
                const err = new Error(
                    `WebAurion est inaccessible (HTTP ${res.status}). Veuillez réessayer.`
                );
                (err as any).status = res.status;
                (err as any).statusText = res.statusText;
                throw err;
            }
            return text;
        } finally {
            clearTimeout(id);
        }
    }

    /**
     * Authentifie un utilisateur avec un nom d'utilisateur et un mot de passe.
     *
     * @param {string} username - Le nom d'utilisateur de l'utilisateur.
     * @param {string} password - Le mot de passe de l'utilisateur.
     * @returns {Promise<boolean>} Indique si les identifiants ont été acceptés.
     * @throws {Error} Si l'authentification échoue.
     */
    public login(username: string, password: string): Promise<boolean> {
        this.profilePhoto = undefined;
        return new Promise<boolean>((resolve, reject) => {
            //Mode de démo
            if (username === "demo" && password === "demo") {
                this.demo_mode = true;
                this.username = "Demo User";
                return resolve(true);
            }
            //Les paramètres nécessaires pour effectuer une requête POST
            const params = new URLSearchParams();
            params.append("username", username);
            params.append("password", password);

            // On envoie la requête de connexion
            this.sendPOST<string>(`/login`, params)
                .then((res) => {
                    if (typeof res !== "string" || !res.trim()) {
                        throw new Error(
                            "Réponse de connexion WebAurion vide ou invalide"
                        );
                    }
                    // On traite la réponse de la connexion
                    // On vérifie si la connexion a réussi
                    if (
                        !res.includes("Login or password invalid") &&
                        !res.includes("Login ou mot de passe invalide")
                    ) {
                        // On récupère le nom de l'utilisateur
                        this.username = getName(res);
                        if (!this.username.trim()) {
                            throw new Error(
                                "WebAurion n'a pas confirmé la connexion. Veuillez réessayer."
                            );
                        }
                        // On repart sur un ViewState propre après login
                        this.clearViewStateCache();
                        resolve(true);
                    }
                    resolve(false);
                })
                .catch((e) => reject(e));
        });
    }

    public async restoreWebSession(): Promise<boolean> {
        try {
            if (
                Platform.OS === "web" &&
                !isTauri() &&
                typeof window !== "undefined" &&
                window.sessionStorage.getItem("studysen:mode") === "demo"
            ) {
                return this.login("demo", "demo");
            }
        } catch {
            /* Private browsing may disable sessionStorage. */
        }
        const html = await this.sendGET<string>("/faces/Planning.xhtml");
        this.username = getName(html).trim();
        return Boolean(this.username);
    }

    //On retourne le nom de l'utilisateur
    public getUsername(): string {
        return this.username;
    }

    // Load only the connected user's own photo, retaining it in session memory.
    public getProfilePhoto(): Promise<string | null> {
        if (this.demo_mode || isTauri()) return Promise.resolve(null);
        return this.runExclusive(async () => {
            if (this.profilePhoto !== undefined) return this.profilePhoto;
            try {
                const page = await this.sendGET<string>(
                    "/faces/Planning.xhtml"
                );
                const sectionId = getSidebarSectionId(page, "Mon compte");
                const viewState = getViewState(page);
                if (!sectionId || !viewState) return null;

                const sidebar = await this.sendSidebarRequest(
                    sectionId,
                    viewState
                );
                const menuId = getSidebarMenuId(
                    getJSFUpdateHtml(sidebar),
                    "Mes informations"
                );
                if (!menuId) return null;
                const params = new URLSearchParams({
                    form: "form",
                    "javax.faces.ViewState":
                        getResponseViewState(sidebar) || viewState,
                    "form:sidebar": "form:sidebar",
                    "form:sidebar_menuid": menuId
                });
                const profile = await this.sendPOST<string>(
                    "/faces/Planning.xhtml",
                    params
                );
                const photoPath = getProfilePhotoPath(profile);
                if (!photoPath) {
                    this.profilePhoto = null;
                    return null;
                }
                const url =
                    Platform.OS === "web"
                        ? photoPath
                        : "https://web.isen-ouest.fr" + photoPath;
                const controller = new AbortController();
                const timer = setTimeout(
                    () => controller.abort(),
                    this.defaultTimeoutMs
                );
                try {
                    // Fetch the bytes before leaving this JSF view; a later page may invalidate its resource ID.
                    const response = await fetch(url, {
                        credentials: "include",
                        redirect: "error",
                        signal: controller.signal
                    });
                    const type = response.headers
                        .get("content-type")
                        ?.split(";")[0]
                        .trim()
                        .toLowerCase();
                    const maxBytes = 5 * 1024 * 1024;
                    if (
                        !response.ok ||
                        !type ||
                        ![
                            "image/jpeg",
                            "image/png",
                            "image/webp",
                            "image/gif"
                        ].includes(type) ||
                        Number(response.headers.get("content-length")) >
                            maxBytes
                    )
                        return null;
                    const bytes = new Uint8Array(await response.arrayBuffer());
                    if (!bytes.length || bytes.length > maxBytes) return null;
                    const alphabet =
                        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
                    let encoded = "";
                    for (let i = 0; i < bytes.length; i += 3) {
                        const a = bytes[i],
                            b = bytes[i + 1] || 0,
                            c = bytes[i + 2] || 0;
                        encoded +=
                            alphabet[a >> 2] +
                            alphabet[((a & 3) << 4) | (b >> 4)] +
                            (i + 1 < bytes.length
                                ? alphabet[((b & 15) << 2) | (c >> 6)]
                                : "=") +
                            (i + 2 < bytes.length ? alphabet[c & 63] : "=");
                    }
                    this.profilePhoto = `data:${type};base64,${encoded}`;
                    return this.profilePhoto;
                } finally {
                    clearTimeout(timer);
                }
            } finally {
                this.clearViewStateCache();
            }
        });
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
        viewState: string
    ): Promise<string> {
        return new Promise<string>(async (resolve, reject) => {
            try {
                // 1 ère sidebar: formId = j_idt46, renderId = sidebar
                const params = getJSFFormParams(
                    "j_idt46",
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
    public sendSidebarSubmenuRequest(
        subMenuId: string,
        viewState: string
    ): Promise<string> {
        return new Promise<string>(async (resolve, reject) => {
            try {
                const params = new URLSearchParams();
                // On ajoute les paramètres nécessaires pour effectuer une requête POST
                params.append("form", "form");
                params.append("javax.faces.ViewState", viewState);
                params.append("form:sidebar", "form:sidebar");
                params.append("form:sidebar_menuid", subMenuId);
                const response = await this.sendPOST<string>(
                    `/faces/Planning.xhtml`,
                    params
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
    public getViewState(subMenuName: string): Promise<string> {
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
                        "291906",
                        viewState
                    );

                    // On récupère le sidebar_menuid correspondant au sous-menu demandé
                    const subMenuId = getSidebarMenuId(
                        sidebarResponse,
                        subMenuName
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
    public isDemo(): boolean {
        return this.demo_mode;
    }

    public sendGET<T>(url: string): Promise<T> {
        if (isTauri()) {
            // On utilise la fonction pour envoyer la requête GET à travers Rust si on est sur l'application de bureau
            return sendTauriCommand("send_get", {
                url: this.baseURL + url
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
        if (isTauri()) {
            // On utilise la fonction pour envoyer la requête POST à travers Rust si on est sur l'application de bureau
            return sendTauriCommand("send_post", {
                url: this.baseURL + url,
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
