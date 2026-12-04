import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    View
} from "react-native";
import { AnimatedPressable, Button } from "@/components/Buttons";
import { Input, Checkbox } from "@/components/Inputs";
import { Bold, Text } from "@/components/Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Dropdown, ErrorModal } from "@/components/Modals";

import useSessionStore from "@/stores/sessionStore";
import Session from "@/webAurion/api/Session";
import { getSecureStoreItem, setSecureStoreItem } from "@/stores/secureStore";
import useSettingsStore, { CAMPUS } from "@/stores/settingsStore";
import { Sheet } from "@/components/Sheet";
import { SafeAreaView } from "react-native-safe-area-context";
import { unregisterDeviceForNotifications } from "@/utils/notificationConfig";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { startAutoSync } from "@/services/syncService";

import { isTauri } from "@/utils/desktop";
import { useWebSession } from "@/hooks/useWebSession";
import { clearAcademicData } from "@/utils/sessionData";

export default function LoginScreen() {
    const router = useRouter();
    const { setSession } = useSessionStore();

    const { settings, setSettings } = useSettingsStore();
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const helpStyles = useMemo(() => createHelpStyles(colors), [colors]);

    const { restoring } = useWebSession(false);
    // Native apps retain credentials in their encrypted store; browsers use cookies.
    useEffect(() => {
        if (Platform.OS === "web" && !isTauri()) return;
        const fetchStoredCredentials = async () => {
            //On récupère les identifiants stockés dans le secure store
            const storedUsername = await getSecureStoreItem("username");
            const storedPassword = await getSecureStoreItem("password");
            if (storedUsername && storedPassword) {
                //On lance la synchronisation en arrière plan
                startAutoSync();
                //On redirige l'utilisateur vers la page principale
                router.replace("/(tabs)");
            } else {
                // On supprime l'enregistrement pour les notifications si l'utilisateur se connecte manuellement
                unregisterDeviceForNotifications();
            }
        };
        fetchStoredCredentials();
    }, []);

    //Menu déroulant pour choisir le campus
    const [campusMenuVisible, setCampusMenuVisible] = useState(false);

    //Checkbox pour se souvenir de l'utilisateur
    const [rememberMe, setRememberMe] = useState(true);
    const [authenticating, setAuthenticating] = useState(false);

    //Utilisateur et mot de passe
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");

    //Message d'erreur
    const [errorVisible, setErrorVisible] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const [helpVisible, setHelpVisible] = useState(false);

    //Gestion de la connexion
    const handleLogin = async () => {
        if (authenticating) return;
        if (username.trim() === "" || password === "") {
            setErrorMessage("Veuillez remplir tous les champs");
            setErrorVisible(true);
            return;
        }
        setAuthenticating(true);

        // Requête de connexion
        const session = new Session();

        session
            .login(username.trim(), password)
            .then(async (res) => {
                if (res) {
                    clearAcademicData();
                    setSession(session);
                    setPassword("");
                    //On sauvegarde la session lorsque l'utilisateur relance l'app
                    if (rememberMe) {
                        await setSecureStoreItem("username", username);
                        await setSecureStoreItem("password", password);
                    }
                    //On sauvegarde le nom d'utilisateur dans les paramètres
                    setSettings("username", session.getUsername());
                    //On lance la synchronisation en arrière plan
                    startAutoSync();
                    router.replace("/(tabs)");
                } else {
                    setErrorMessage(
                        "Nom d'utilisateur ou mot de passe incorrect"
                    );
                    setErrorVisible(true);
                }
                setAuthenticating(false);
            })
            .catch((e) => {
                //Erreur de connexion
                setAuthenticating(false);
                setErrorMessage(
                    "Une erreur est survenue lors de la connexion: " + e.message
                );
                setErrorVisible(true);
            });
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView
                behavior={"padding"}
                style={styles.containerView}
            >
                {/* Bouton pour choisir le campus */}
                <AnimatedPressable
                    style={styles.campusSelect}
                    onPress={() => setCampusMenuVisible(true)}
                >
                    <Text style={styles.campusSelectText}>
                        Campus de {settings.campus}
                    </Text>
                    <MaterialIcons
                        name="keyboard-arrow-down"
                        size={24}
                        color={colors.black}
                    />
                </AnimatedPressable>
                <Dropdown
                    visible={campusMenuVisible}
                    setVisible={setCampusMenuVisible}
                    title="Campus"
                    icon="location-city"
                    options={[...CAMPUS]}
                    selectedItem={settings.campus}
                    setSelectedItem={(newCampus) =>
                        setSettings(
                            "campus",
                            newCampus as (typeof CAMPUS)[number]
                        )
                    }
                    modalBoxStyle={styles.dropdownBoxStyle}
                ></Dropdown>

                {/* Haut de la page */}
                <View style={styles.headerBox}>
                    <MaterialIcons name="login" style={styles.headerIcon} />
                    <Text style={styles.headerTitle}>Connexion</Text>
                    <Text style={styles.headerLabel}>
                        Utilisez les identifiants de l'ENT
                    </Text>
                </View>
                {restoring && (
                    <Text accessibilityLiveRegion="polite">
                        Vérification de la session…
                    </Text>
                )}
                {/* Champs */}
                <View style={styles.fieldsBox}>
                    <Input
                        accessibilityLabel="Identifiant ENT"
                        editable={!authenticating}
                        placeholder="Nom d'utilisateur (p_nom)"
                        icon="account-circle"
                        onChangeText={(text) => setUsername(text)}
                        value={username}
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect={false}
                        numberOfLines={1}
                    />
                    <Input
                        accessibilityLabel="Mot de passe"
                        editable={!authenticating}
                        onSubmitEditing={() => void handleLogin()}
                        returnKeyType="go"
                        placeholder="Mot de passe"
                        icon="key"
                        onChangeText={(text) => setPassword(text)}
                        value={password}
                        autoComplete="password"
                        autoCapitalize="none"
                        autoCorrect={false}
                        numberOfLines={1}
                        password
                    />
                    {(Platform.OS !== "web" || isTauri()) && (
                        <Checkbox
                            status={rememberMe ? "checked" : "unchecked"}
                            onPress={() => setRememberMe(!rememberMe)}
                            color={colors.primary}
                            text="Se souvenir de moi"
                        />
                    )}
                </View>
                {/* Boutons du bas */}
                <View style={styles.actionBox}>
                    <Button
                        title="Se connecter"
                        onPress={handleLogin}
                        style={styles.actionLogin}
                        isLoading={authenticating}
                    ></Button>
                    {Platform.OS === "web" && !isTauri() && (
                        <Pressable
                            accessibilityRole="button"
                            onPress={async () => {
                                if (authenticating) return;
                                const demo = new Session();
                                await demo.login("demo", "demo");
                                clearAcademicData();
                                setSession(demo);
                                setSettings("username", demo.getUsername());
                                startAutoSync();
                                router.replace("/(tabs)");
                            }}
                            style={styles.actionHelp}
                        >
                            <Text>
                                Découvrir avec des données de démonstration
                            </Text>
                        </Pressable>
                    )}
                    <Pressable
                        onPress={() => setHelpVisible(true)}
                        style={styles.actionHelp}
                    >
                        <Text>J'ai besoin d'aide</Text>
                    </Pressable>
                </View>

                {/* Modal d'aide */}
                <Sheet
                    visible={helpVisible}
                    setVisible={setHelpVisible}
                    sheetStyle={helpStyles.container}
                >
                    <Text style={helpStyles.subtitle}>
                        Comment se connecter ?
                    </Text>
                    <Text style={helpStyles.paragraph}>
                        Utilisez votre{" "}
                        <Text style={helpStyles.important}>
                            identifiant d'ENT
                        </Text>{" "}
                        qui vous permet l'accès à <Bold>WebAurion</Bold> et{" "}
                        <Bold>Moodle</Bold>.
                    </Text>
                    <Text style={helpStyles.paragraph}>
                        L'identifiant est de la forme{" "}
                        <Text style={helpStyles.important}>p_nom</Text>. La
                        première lettre de votre <Bold>prénom</Bold> suivie de
                        votre <Bold>nom de famille</Bold>.
                    </Text>
                    <Text style={helpStyles.subtitle}>
                        Encore des problèmes ?
                    </Text>
                    <Text style={helpStyles.paragraph}>
                        Vous n'arrivez toujours pas à vous connecter ? Essayer
                        de <Bold>changer votre mot de passe</Bold>.
                    </Text>
                    <Link
                        href={
                            "https://web.isen-ouest.fr/password/index.php?action=sendtoken"
                        }
                    >
                        <View style={helpStyles.link}>
                            <MaterialIcons
                                name="open-in-new"
                                size={20}
                                color={colors.black}
                            />
                            <Text>Mot de passe oublié</Text>
                        </View>
                    </Link>
                </Sheet>

                {/* Modal d'erreur */}
                <ErrorModal
                    visible={errorVisible}
                    message={errorMessage}
                    setVisible={(visible) => setErrorVisible(visible)}
                />
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        //
        // Containers
        //
        container: {
            flex: 1,
            justifyContent: "space-around",
            backgroundColor: colors.background
        },
        containerView: {
            width: "100%",
            flex: 1,
            justifyContent: "space-between",
            alignItems: "center",
            maxWidth: getResponsiveMaxWidth(),
            marginHorizontal: "auto",
            padding: 20
        },
        //
        // Campus selection
        //
        campusSelect: {
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 15,
            paddingVertical: 8,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 999,
            gap: 5
        },
        campusSelectText: {
            color: colors.black,
            fontSize: 14,
            fontWeight: 600
        },
        dropdownBoxStyle: {
            width: 250,
            display: "flex",
            justifyContent: "flex-start",
            alignItems: "flex-start"
        },
        //
        // Header section
        //
        headerBox: {
            width: "100%"
        },
        headerTitle: {
            fontSize: 40
        },
        headerIcon: {
            fontSize: 52,
            color: colors.primary
        },
        headerLabel: {
            color: colors.darkGray,
            marginLeft: 3
        },
        //
        // Fields section
        //
        fieldsBox: {
            alignItems: "flex-start",
            width: "100%",
            gap: 25
        },
        //
        // Actions section
        //
        actionBox: {
            alignItems: "center",
            justifyContent: "center",
            width: "100%"
        },
        actionLogin: {
            width: "100%"
        },
        actionHelp: {
            alignItems: "center",
            gap: 10,
            color: colors.darkGray,
            fontWeight: 600,
            padding: 20
        }
    });

const createHelpStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        //
        // Help styles
        //
        container: {
            alignItems: "flex-start",
            padding: 20,
            gap: 20
        },
        subtitle: {
            fontSize: 18,
            fontWeight: "bold",
            color: colors.black
        },
        paragraph: {
            color: colors.darkGray
        },
        important: {
            color: colors.primary,
            fontWeight: "bold"
        },
        link: {
            flexDirection: "row",
            gap: 5,
            alignItems: "center",
            backgroundColor: colors.light,
            paddingBlock: 5,
            paddingInline: 10,
            borderRadius: 5
        }
    });
