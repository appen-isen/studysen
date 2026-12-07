import React, { useEffect, useRef } from "react";
import { Tabs } from "expo-router";
import useColors from "@/hooks/useColors";
import { radius } from "@/constants/tokens";
import { AppIcon, type AppIconName } from "@/components/icons";
import { useTheme } from "@/providers/ThemeProvider";
import {
    AppState,
    AppStateStatus,
    ColorValue,
    View,
    StyleSheet
} from "react-native";
import {
    DockSpaceContext,
    dockSpaceFor,
    FloatingDock,
    HIDDEN_FROM_DOCK
} from "@/components/FloatingDock";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SideDrawerProvider } from "@/components/ProfileMenu";
import { useSyncStore } from "@/stores/syncStore";
import { usePostsStore } from "@/stores/clubsStore";
import { startAutoSync, stopAutoSync } from "@/services/syncService";
import useSettingsStore from "@/stores/settingsStore";

//Code correspondant à la bottom nav de l'application

// Icône d'onglet : pleine quand l'onglet est actif (jeu d'icônes Studysen)
function TabBarIcon({
    name,
    color,
    focused
}: {
    name: AppIconName;
    color: ColorValue;
    focused: boolean;
}) {
    return (
        <AppIcon name={name} size={26} color={String(color)} filled={focused} />
    );
}

export default function TabLayout() {
    //On utilise un hook pour gérer l'état de l'application (arrivée en arrière-plan, en premier plan, etc.)
    const appState = useRef(AppState.currentState);
    const hasLaunched = useRef(false);

    // Récupérer l'état des nouveaux posts
    const hasNewPost = usePostsStore((state) => state.hasNewPost);
    // Réglage « Afficher l'onglet Profil »
    const profileInDock = useSettingsStore(
        (state) => state.settings.profileInDock
    );
    const colors = useColors();
    const { colors: semantic } = useTheme();
    const insets = useSafeAreaInsets();

    const checkAndSync = () => {
        const lastSyncDate = useSyncStore.getState().lastSyncDate;
        if (
            lastSyncDate instanceof Date &&
            Date.now() - lastSyncDate.getTime() > 5 * 60 * 1000
        ) {
            // Plus de 5 minutes se sont écoulées depuis la dernière synchronisation
            stopAutoSync();
            useSyncStore.getState().clearAlreadySyncedPlanning();
            startAutoSync();
        }
    };

    useEffect(() => {
        const handleAppStateChange = (nextAppState: AppStateStatus) => {
            // Déclencher uniquement si on revient au premier plan APRES le lancement initial
            if (
                (appState.current === "inactive" ||
                    appState.current === "background") &&
                nextAppState === "active"
            ) {
                if (hasLaunched.current) {
                    checkAndSync();
                }
            }

            appState.current = nextAppState;
            hasLaunched.current = true;
        };

        const subscription = AppState.addEventListener(
            "change",
            handleAppStateChange
        );

        return () => subscription.remove();
    }, []);

    return (
        // Espace réservé sous le contenu des onglets pour le dock
        <DockSpaceContext.Provider value={dockSpaceFor(insets.bottom)}>
        {/* Panneau latéral : la page (dock compris) glisse à son ouverture */}
        <SideDrawerProvider>
        <Tabs
            // Dock attaché : se cache au défilement (voir components/FloatingDock.tsx)
            tabBar={(props) => <FloatingDock {...props} />}
            screenOptions={{
                tabBarActiveTintColor: colors.foreground,
                tabBarInactiveTintColor: colors.muted,
                headerShown: false
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: "Accueil",
                    tabBarIcon: ({ color, focused }) => (
                        <TabBarIcon name="home" color={color} focused={focused} />
                    )
                }}
            />
            <Tabs.Screen
                name="planning"
                options={{
                    title: "Cours",
                    tabBarIcon: ({ color, focused }) => (
                        <TabBarIcon
                            name="calendar"
                            color={color}
                            focused={focused}
                        />
                    )
                }}
            />
            <Tabs.Screen
                name="clubs"
                options={{
                    title: "Clubs",
                    tabBarIcon: ({ color, focused }) => (
                        <View>
                            <TabBarIcon
                                name="clubs"
                                color={color}
                                focused={focused}
                            />
                            {hasNewPost && (
                                <View
                                    accessibilityLabel="Nouveaux posts"
                                    style={[
                                        styles.badge,
                                        {
                                            backgroundColor: semantic.brand,
                                            borderColor: semantic.background
                                        }
                                    ]}
                                />
                            )}
                        </View>
                    )
                }}
            />
            <Tabs.Screen
                name="settings"
                // Par défaut dans le dock, en dernier. Réglage désactivé : hors du dock,
                // le profil s'ouvre depuis le panneau latéral (avatar).
                // Pas de `href: null` : Expo Router renverrait alors vers l'accueil.
                options={{
                    title: "Profil",
                    tabBarItemStyle: profileInDock
                        ? undefined
                        : HIDDEN_FROM_DOCK,
                    tabBarIcon: ({ color, focused }) => (
                        <TabBarIcon
                            name="profile"
                            color={color}
                            focused={focused}
                        />
                    )
                }}
            />
            <Tabs.Screen
                name="notes"
                options={{ title: "Notes", tabBarItemStyle: HIDDEN_FROM_DOCK }}
            />
            {/* Mes expériences internationales : pages pleines, ouvertes depuis le panneau latéral */}
            <Tabs.Screen
                name="international"
                options={{
                    title: "International",
                    tabBarItemStyle: HIDDEN_FROM_DOCK
                }}
            />
            <Tabs.Screen
                name="international-new"
                options={{
                    title: "Partir à l'international",
                    tabBarItemStyle: HIDDEN_FROM_DOCK
                }}
            />
        </Tabs>
        </SideDrawerProvider>
        </DockSpaceContext.Provider>
    );
}

const styles = StyleSheet.create({
    // Pastille "nouveaux posts" : rouge de marque, liseré de la couleur du fond
    badge: {
        position: "absolute",
        top: -2,
        right: -6,
        width: 12,
        height: 12,
        borderRadius: radius.full,
        borderWidth: 2
    }
});
