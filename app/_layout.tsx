import { initializeSettingsStore } from "@/stores/settingsStore";
import { initializeSyncStores } from "@/stores/syncStore";
import { initializeTelemetryStores } from "@/stores/telemetryStore";
import { initializeWebaurionStores } from "@/stores/webaurionStore";
import { initializePostsStore } from "@/stores/clubsStore";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFonts } from "expo-font";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import useColors, { useColorScheme_ } from "@/hooks/useColors";
import * as SystemUI from "expo-system-ui";
import "react-native-reanimated";
import { ActivityIndicator, Platform, View, Text } from "react-native";
import useSessionStore from "@/stores/sessionStore";
import { stopAutoSync } from "@/services/syncService";
import { clearAcademicData } from "@/utils/sessionData";

//Layout par défaut de l'application
export { ErrorBoundary } from "expo-router";

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
    const [loaded, error] = useFonts({
        ...FontAwesome.font
    });

    //Etat de chargement des stores
    const [storeLoaded, setStoreLoaded] = useState(false);

    // Expo Router uses Error Boundaries to catch errors in the navigation tree.
    useEffect(() => {
        if (error) throw error;
    }, [error]);

    useEffect(() => {
        if (loaded) {
            SplashScreen.hideAsync();
        }
    }, [loaded]);

    useEffect(() => {
        const initStores = async () => {
            await initializeWebaurionStores();
            await initializeSyncStores();
            await initializeSettingsStore();
            await initializeTelemetryStores();
            await initializePostsStore();
        };
        //On initialise les stores
        initStores()
            .catch(() => {
                // Defaults remain usable if a browser denies access to local storage.
            })
            .finally(() => setStoreLoaded(true));
    }, []);

    if (!loaded || !storeLoaded) {
        return (
            <View
                style={{
                    flex: 1,
                    justifyContent: "center",
                    alignItems: "center",
                    gap: 16,
                    backgroundColor: "#fff"
                }}
            >
                <ActivityIndicator
                    color="#b33a2c"
                    accessibilityLabel="Chargement de Studysen"
                />
                <Text style={{ color: "#242424", fontSize: 16 }}>
                    Chargement de Studysen…
                </Text>
            </View>
        );
    }

    return <RootLayoutNav />;
}

//Il s'agit de la navigation principale de l'application
function RootLayoutNav() {
    const router = useRouter();
    useEffect(() => {
        if (Platform.OS !== "web") return;
        const expired = () => {
            stopAutoSync();
            useSessionStore.getState().clearSession();
            clearAcademicData();
            router.replace("/login");
        };
        window.addEventListener("studysen:session-expired", expired);
        return () =>
            window.removeEventListener("studysen:session-expired", expired);
    }, [router]);
    const colorScheme = useColorScheme_();
    const colors = useColors();

    useEffect(() => {
        SystemUI.setBackgroundColorAsync(colors.background);
    }, [colors.background]);

    return (
        <>
            {/* Texte sombre en thème clair, texte clair en thème sombre, fond transparent */}
            <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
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
            </Stack>
        </>
    );
}
