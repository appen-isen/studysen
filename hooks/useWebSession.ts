import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import { isTauri } from "@/utils/desktop";
import Session from "@/webAurion/api/Session";
import useSessionStore from "@/stores/sessionStore";
import useSettingsStore from "@/stores/settingsStore";
import { startAutoSync } from "@/services/syncService";
import { clearAcademicData } from "@/utils/sessionData";

let pending: Promise<Session | null> | null = null;
function restore() {
    if (!pending) {
        const session = new Session();
        pending = session
            .restoreWebSession()
            .then((ok) => (ok ? session : null))
            .finally(() => {
                pending = null;
            });
    }
    return pending;
}

export function useWebSession(requireSession = true) {
    const browser = Platform.OS === "web" && !isTauri();
    const session = useSessionStore((state) => state.session);
    const router = useRouter();
    const [restoring, setRestoring] = useState(browser && !session);
    useEffect(() => {
        if (!browser || session) {
            setRestoring(false);
            return;
        }
        let active = true;
        setRestoring(true);
        restore()
            .then((restored) => {
                if (!active || useSessionStore.getState().session) return;
                if (restored) {
                    const settings = useSettingsStore.getState();
                    if (settings.settings.username !== restored.getUsername())
                        clearAcademicData();
                    settings.setSettings("username", restored.getUsername());
                    useSessionStore.getState().setSession(restored);
                    startAutoSync();
                    if (!requireSession) router.replace("/(tabs)");
                } else if (requireSession) router.replace("/login");
            })
            .catch(() => {
                if (active && requireSession) router.replace("/login");
            })
            .finally(() => {
                if (active) setRestoring(false);
            });
        return () => {
            active = false;
        };
    }, [browser, session, requireSession, router]);
    return { browser, session, restoring };
}
