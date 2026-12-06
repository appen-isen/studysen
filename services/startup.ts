import { getSecureStoreItem } from "@/stores/secureStore";
import { startAutoSync } from "./syncService";
import { enableBackgroundSync } from "./backgroundSync";

// Premier écran de l'application
export type StartupRoute = "/login" | "/(tabs)";

let startupRoute: StartupRoute = "/login";
let syncPending = false;

// Choisit le premier écran pendant l'écran de lancement (splash), avant tout rendu :
// avec des identifiants enregistrés on ouvre directement l'accueil, sans passer
// par la page de connexion. Même comportement que l'ancienne connexion automatique
// de app/login.tsx : la synchronisation démarre en arrière-plan, mais seulement
// après l'écran de lancement (voir startDeferredSync) : lancée pendant le démarrage,
// elle occupait le thread JS et retardait la sortie du splash.
export async function prepareStartup(): Promise<StartupRoute> {
    const [username, password] = await Promise.all([
        getSecureStoreItem("username"),
        getSecureStoreItem("password")
    ]);
    if (username && password) {
        startupRoute = "/(tabs)";
        syncPending = true;
    } else {
        startupRoute = "/login";
        syncPending = false;
    }
    return startupRoute;
}

// Lance la synchronisation différée (une seule fois), une fois l'application affichée
export function startDeferredSync() {
    if (!syncPending) return;
    syncPending = false;
    startAutoSync();
    // Planning et notes relus aussi quand l'app est fermée
    void enableBackgroundSync();
}

export function getStartupRoute(): StartupRoute {
    return startupRoute;
}
