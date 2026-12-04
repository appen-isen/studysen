// Code permettant à l'application de fonctionner en tant qu'application de bureau (Windows, Mac, Linux) avec Tauri

// Permet de distinguer l'appli de bureau Tauri (qui tourne aussi avec Platform.OS === "web")
// d'un vrai navigateur web (Expo web), qui n'a pas accès au pont Tauri
export function isTauri(): boolean {
    return typeof window !== "undefined" && "__TAURI__" in window;
}

export const sendTauriCommand = async (command: string, args: any) => {
    //Si Tauri est disponible, on envoie la commande
    if (typeof window !== "undefined" && "__TAURI__" in window) {
        // @ts-ignore
        const { invoke } = window.__TAURI__.core;
        return await invoke(command, args);
    } else {
        throw new Error("Le pont Tauri est indisponible dans ce navigateur.");
    }
};
