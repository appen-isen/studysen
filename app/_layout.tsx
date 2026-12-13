import "../global.css";
import { PortalHost } from "@rn-primitives/portal";
import { initializeSettingsStore } from "@/stores/settingsStore";
import { initializeSyncStores } from "@/stores/syncStore";
import { initializeTelemetryStores } from "@/stores/telemetryStore";
import { initializeWebaurionStores } from "@/stores/webaurionStore";
import { initializePostsStore } from "@/stores/clubsStore";
import { prepareStartup, startDeferredSync } from "@/services/startup";
import { initializeProfileStore } from "@/stores/profileStore";
import { initializeAbsencesStore } from "@/stores/absencesStore";
import { initializeInternationalStore } from "@/stores/internationalStore";
import { initializeCacheStore } from "@/stores/cacheStore";
import { initializeNotificationsInbox } from "@/stores/notificationsInboxStore";
import { initializeReleaseNotes } from "@/services/releaseNotes";
import { useAppFonts } from "@/hooks/useAppFonts";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useState } from "react";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { LaunchScreen } from "@/components/LaunchScreen";
import { PromoChoicePrompt } from "@/components/PromoPicker";
import { useNotificationRouting } from "@/hooks/useNotificationRouting";
import { useAppUpdateWatcher } from "@/hooks/useAppUpdate";
import { useReleaseNotesOnLaunch } from "@/hooks/useReleaseNotes";
import "react-native-reanimated";
// Définit la tâche de fond (planning, notes) dès le chargement de l'app
import "@/services/backgroundSync";

//Layout par défaut de l'application
export { ErrorBoundary } from "expo-router";

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    // Polices embarquées ; en cas d'échec ou de délai dépassé, repli sur la police système
    const fontsReady = useAppFonts();

    //Etat de chargement des stores
    const [storeLoaded, setStoreLoaded] = useState(false);

    useEffect(() => {
        const startedAt = Date.now();
        const initStores = async () => {
            // Lectures indépendantes du stockage : en parallèle
            await Promise.all([
                initializeWebaurionStores(),
                initializeSyncStores(),
                initializeSettingsStore(),
                initializeTelemetryStores(),
                initializePostsStore(),
                initializeProfileStore(),
                initializeAbsencesStore(),
                initializeInternationalStore(),
                initializeCacheStore(),
                initializeNotificationsInbox(),
                initializeReleaseNotes(),
                // Premier écran (accueil ou connexion), décidé avant d'afficher quoi que ce soit
                prepareStartup()
            ]);
            if (__DEV__) {
                console.log(
                    `[startup] stores ready in ${Date.now() - startedAt} ms`
                );
            }
        };
        //On initialise les stores
        // Une erreur d'initialisation ne doit jamais bloquer l'app sur le splash
        initStores()
            .catch((error) =>
                console.warn("Store initialization failed", error)
            )
            .finally(() => setStoreLoaded(true));
    }, []);

    if (!fontsReady || !storeLoaded) {
        return null;
    }

    return (
        <ThemeProvider>
            <RootLayoutNav />
        </ThemeProvider>
    );
}

//Il s'agit de la navigation principale de l'application
function RootLayoutNav() {
    // Toucher une notification (ex. nouvelle absence) ouvre la page liée
    useNotificationRouting();
    // Mises à jour OTA : vérification, téléchargement et notification
    useAppUpdateWatcher();
    // Fiche « Nouveautés » au premier lancement après une mise à jour
    const showReleaseNotes = useReleaseNotesOnLaunch();
    const onLaunchFinished = useCallback(() => {
        startDeferredSync();
        showReleaseNotes();
    }, [showReleaseNotes]);

    return (
        <>
            <Stack
                screenOptions={{
                    headerShown: false
                }}
            >
                <Stack.Screen name="login" />
                {/* Les parenthèrese permettent de faire comme si les routes étaient directement à la racine de /app
            Par exemple, <Link href="notes-help" /> est possible au lieu de <Link href="(modals)/notes-help" />
            */}
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                    name="(settings)"
                    options={{
                        presentation: "modal",
                        animation: "slide_from_right"
                    }}
                />
                {/* Fiches floutées dimensionnées à leur contenu */}
                <Stack.Screen
                    name="(modals)/credits"
                    options={{
                        presentation: "transparentModal",
                        animation: "none"
                    }}
                />
                <Stack.Screen
                    name="(modals)/whats-new"
                    options={{
                        presentation: "transparentModal",
                        animation: "none"
                    }}
                />
            </Stack>
            <PortalHost />
            {/* Plusieurs promotions cette année : l'étudiant choisit la sienne */}
            <PromoChoicePrompt />
            {/* Relève animée du splash natif (masque lui-même le splash natif) */}
            <LaunchScreen onFinish={onLaunchFinished} />
        </>
    );
}
