import {
    ActivityIndicator,
    KeyboardAvoidingView,
    ScrollView,
    TextInput,
    useWindowDimensions,
    View
} from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming
} from "react-native-reanimated";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Link, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { CircleAlert, Eye, EyeOff, Lock, User } from "lucide-react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";
import { BrandLogo } from "@/components/BrandLogo";

import useLaunchStore from "@/stores/launchStore";
import useSessionStore from "@/stores/sessionStore";
import { Session } from "@/webAurion/api/Session";
import { getSecureStoreItem, setSecureStoreItem } from "@/stores/secureStore";
import useSettingsStore from "@/stores/settingsStore";
import { unregisterDeviceForNotifications } from "@/utils/notificationConfig";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { enableAutoRelogin, startAutoSync } from "@/services/syncService";
import { enableBackgroundSync } from "@/services/backgroundSync";
import { getUserErrorMessage } from "@/webAurion/api/errors";

const PASSWORD_RESET_URL =
    "https://web.isen-ouest.fr/password/index.php?action=sendtoken";

// Les identifiants sont toujours mémorisés pour la connexion automatique
// (la case « Se souvenir de moi » n'apparaît plus sur la maquette)
const REMEMBER_CREDENTIALS = true;

// Montée de la page : même accélération/décélération que la relève du splash
const SLIDE_EASE = Easing.bezier(0.65, 0, 0.35, 1);
const SLIDE_MS = 500;

export default function LoginScreen() {
    const router = useRouter();
    const { setSession } = useSessionStore();
    const { setSettings } = useSettingsStore();
    const { colors } = useTheme();

    // Entrée : la page monte depuis le bas une fois la relève du splash
    // terminée (LaunchScreen signale launchStore). Partie sous l'écran au
    // premier rendu : aucune image du formulaire ne peut apparaître avant.
    const launchDone = useLaunchStore((state) => state.done);
    const reduceMotion = useReducedMotion();
    const { height } = useWindowDimensions();
    const slide = useSharedValue(reduceMotion ? 0 : height);

    useEffect(() => {
        if (!launchDone || reduceMotion) return;
        slide.set(withTiming(0, { duration: SLIDE_MS, easing: SLIDE_EASE }));
    }, [launchDone, reduceMotion, slide]);

    const slideStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: slide.value }]
    }));

    //Connexion automatique
    useEffect(() => {
        const fetchStoredCredentials = async () => {
            //On récupère les identifiants stockés dans le secure store
            const storedUsername = await getSecureStoreItem("username");
            const storedPassword = await getSecureStoreItem("password");
            if (storedUsername && storedPassword) {
                //On lance la synchronisation en arrière plan
                startAutoSync();
                void enableBackgroundSync();
                //On redirige l'utilisateur vers la page principale
                router.replace("/(tabs)");
            } else {
                // On supprime l'enregistrement pour les notifications si l'utilisateur se connecte manuellement
                unregisterDeviceForNotifications();
            }
        };
        fetchStoredCredentials();
    }, [router]);

    const [authenticating, setAuthenticating] = useState(false);

    //Utilisateur et mot de passe
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [passwordVisible, setPasswordVisible] = useState(false);
    const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
    const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

    //Message d'erreur, affiché sous le formulaire
    const [errorMessage, setErrorMessage] = useState("");

    //Gestion de la connexion
    const handleLogin = async () => {
        if (username === "" || password === "") {
            setErrorMessage("Veuillez remplir tous les champs");
            return;
        }
        setErrorMessage("");
        setAuthenticating(true);

        // Requête de connexion
        const session = new Session();

        // Connexion explicite : aucune session SSO d'un compte précédent ne doit
        // être reprise, on repart d'une session ISEN vierge
        session
            .logoutSso()
            .then(() => session.login(username, password))
            .then(async (res) => {
                if (res) {
                    // Reconnexion automatique quand la session expire
                    // (identifiants enregistrés juste en dessous)
                    if (REMEMBER_CREDENTIALS) enableAutoRelogin(session);
                    setSession(session);
                    //On sauvegarde la session lorsque l'utilisateur relance l'app
                    if (REMEMBER_CREDENTIALS) {
                        await setSecureStoreItem("username", username);
                        await setSecureStoreItem("password", password);
                    }
                    //On sauvegarde le nom d'utilisateur dans les paramètres
                    setSettings("username", session.getUsername());
                    //On lance la synchronisation en arrière plan, avec la session
                    //qui vient d'être ouverte (pas de seconde connexion)
                    startAutoSync({ sessionReady: true });
                    // Planning et notes relus aussi quand l'app est fermée
                    void enableBackgroundSync();
                    router.replace("/(tabs)");
                } else {
                    setErrorMessage(
                        "Nom d'utilisateur ou mot de passe incorrect"
                    );
                }
                setAuthenticating(false);
            })
            .catch((e) => {
                //Erreur de connexion
                setAuthenticating(false);
                console.warn("Login failed:", e);
                setErrorMessage(
                    getUserErrorMessage(
                        e,
                        "Une erreur est survenue lors de la connexion. Réessayez dans quelques instants."
                    )
                );
            });
    };

    return (
        <Animated.View
            style={[
                { flex: 1, backgroundColor: colors.background },
                slideStyle
            ]}
        >
            <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
                <KeyboardAvoidingView behavior="padding" className="flex-1">
                    <ScrollView
                        contentContainerClassName="grow"
                        keyboardShouldPersistTaps="handled"
                    >
                        <View
                            className="w-full grow self-center px-6 pb-6 pt-16"
                            style={{ maxWidth: getResponsiveMaxWidth() }}
                        >
                            {/* Marque */}
                            <View className="items-center gap-1">
                                <BrandLogo variant="wordmark" height={48} />
                                <Text variant="body" tone="muted">
                                    Le réseau social des étudiants
                                </Text>
                            </View>

                            {/* Titre du formulaire, centré sous le logo */}
                            <View className="mt-14 items-center gap-1">
                                <Text variant="heading">Se connecter</Text>
                                <Text variant="body" tone="muted">
                                    Accédez à votre compte étudiant
                                </Text>
                            </View>

                            {/* Champs */}
                            <View className="mt-8 gap-5">
                                <View className="gap-2">
                                    <Label
                                        nativeID="username-label"
                                        onPress={() =>
                                            usernameRef.current?.focus()
                                        }
                                    >
                                        Identifiant étudiant
                                    </Label>
                                    <Input
                                        ref={usernameRef}
                                        size="lg"
                                        leading={
                                            <Icon
                                                as={User}
                                                className="size-5 text-muted-foreground"
                                            />
                                        }
                                        aria-labelledby="username-label"
                                        accessibilityLabel="Identifiant étudiant"
                                        placeholder="Ex. : p_nom"
                                        onChangeText={(text) =>
                                            setUsername(text)
                                        }
                                        value={username}
                                        autoComplete="username"
                                        textContentType="username"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        spellCheck={false}
                                        returnKeyType="next"
                                        onSubmitEditing={() =>
                                            passwordRef.current?.focus()
                                        }
                                        submitBehavior="submit"
                                    />
                                </View>

                                <View className="gap-2">
                                    <Label
                                        nativeID="password-label"
                                        onPress={() =>
                                            passwordRef.current?.focus()
                                        }
                                    >
                                        Mot de passe
                                    </Label>
                                    <Input
                                        ref={passwordRef}
                                        size="lg"
                                        leading={
                                            <Icon
                                                as={Lock}
                                                className="size-5 text-muted-foreground"
                                            />
                                        }
                                        trailing={
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onPress={() =>
                                                    setPasswordVisible(
                                                        !passwordVisible
                                                    )
                                                }
                                                hitSlop={4}
                                                accessibilityLabel={
                                                    passwordVisible
                                                        ? "Masquer le mot de passe"
                                                        : "Afficher le mot de passe"
                                                }
                                            >
                                                <Icon
                                                    as={
                                                        passwordVisible
                                                            ? EyeOff
                                                            : Eye
                                                    }
                                                    className="size-5 text-foreground"
                                                />
                                            </Button>
                                        }
                                        aria-labelledby="password-label"
                                        accessibilityLabel="Mot de passe"
                                        placeholder="Votre mot de passe"
                                        onChangeText={(text) =>
                                            setPassword(text)
                                        }
                                        value={password}
                                        secureTextEntry={!passwordVisible}
                                        autoComplete="current-password"
                                        textContentType="password"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        spellCheck={false}
                                        returnKeyType="go"
                                        onSubmitEditing={handleLogin}
                                    />
                                </View>

                                {/* Réinitialisation sur le site de l'ISEN */}
                                <Link href={PASSWORD_RESET_URL} asChild>
                                    <Button
                                        variant="link"
                                        className="self-end"
                                        accessibilityLabel="Mot de passe oublié, réinitialiser sur le site de l'ISEN"
                                    >
                                        <Text>Mot de passe oublié ?</Text>
                                    </Button>
                                </Link>
                            </View>

                            {/* Erreur de connexion, annoncée aux lecteurs d'écran */}
                            {errorMessage !== "" && (
                                <View
                                    className="mt-2 flex-row items-start gap-2"
                                    role="alert"
                                    accessibilityLiveRegion="polite"
                                >
                                    <Icon
                                        as={CircleAlert}
                                        className="mt-0.5 size-4 text-destructive"
                                    />
                                    <Text
                                        variant="bodySmall"
                                        tone="destructive"
                                        className="flex-1"
                                    >
                                        {errorMessage}
                                    </Text>
                                </View>
                            )}

                            <Button
                                size="lg"
                                className="mt-6"
                                onPress={handleLogin}
                                disabled={authenticating}
                                accessibilityState={{ busy: authenticating }}
                            >
                                {authenticating && (
                                    <ActivityIndicator
                                        color={colors.primaryForeground}
                                    />
                                )}
                                <Text>Se connecter</Text>
                            </Button>

                            {/* Pied de page */}
                            <View className="mt-auto items-center pt-12">
                                <Text variant="bodySmall" tone="muted">
                                    Powered by{" "}
                                    <Text variant="label" tone="default">
                                        Appen
                                    </Text>
                                </Text>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Animated.View>
    );
}
