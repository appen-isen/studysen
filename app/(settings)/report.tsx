import {
    View,
    StyleSheet,
    ActivityIndicator,
    Image,
    Modal,
    Pressable,
    ScrollView
} from "react-native";
import { Bold, Text } from "@/components/Texts";
import { Page, PageHeader } from "@/components/Page";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { radius, textStyle } from "@/constants/tokens";
import { AnimatedPressable } from "@/components/Buttons";
import { useMemo, useState } from "react";
import { Input } from "@/components/Inputs";
import { MaterialIcons } from "@expo/vector-icons";
import { Sheet } from "@/components/Sheet";
import { ErrorModal, SuccessModal } from "@/components/Modals";
import useSettingsStore from "@/stores/settingsStore";
import * as ImagePicker from "expo-image-picker";
import * as Device from "expo-device";
import { API_BASE_URL } from "@/utils/config";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { fetch } from "expo/fetch";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Info, Send, X } from "lucide-react-native";

// Nombre maximum de captures d'écran
const MAX_IMAGES = 5;

//La page de signalement d'un problème
export default function Report() {
    const { settings } = useSettingsStore();
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [isSuggestion, setIsSuggestion] = useState<boolean>(false);
    const [description, setDescription] = useState<string>("");
    const [reproductionSteps, setReproductionSteps] = useState<string>("");
    const [additionnalData, setAdditionnalData] = useState<boolean>(true);
    const [images, setImages] = useState<string[]>([]);
    // Index de l'image affichée en grand (null = visionneuse fermée)
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);
    const [isLoading, setLoading] = useState<boolean>(false);
    const [username, setUsername] = useState<string>("");

    //Modals
    const [infoVisible, setInfoVisible] = useState<boolean>(false);
    const [errorVisible, setErrorVisible] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [successVisible, setSuccessVisible] = useState<boolean>(false);

    //Ajout de captures d'écran (plusieurs images possibles)
    const pickImages = async () => {
        try {
            const { status } =
                await ImagePicker.requestMediaLibraryPermissionsAsync();
            //Pas de permission, on affiche une alerte
            if (status !== "granted") {
                setErrorMessage(
                    "Permission refusée. L'accès à la galerie est nécessaire pour sélectionner une image."
                );
                setErrorVisible(true);
                return;
            }

            //On ouvre la galerie d'images (sélection multiple)
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images"],
                allowsMultipleSelection: true,
                selectionLimit: MAX_IMAGES - images.length,
                quality: 0.7,
                base64: true
            });

            if (result.canceled) return;

            const accepted: string[] = [];
            let oversized = 0;
            for (const asset of result.assets) {
                if (!asset.base64) continue;
                const fileSize = (asset.base64.length * 0.75) / 1024 / 1024;
                //On vérifie la taille de chaque image
                if (fileSize > 10) {
                    oversized++;
                    continue;
                }
                accepted.push(asset.base64);
            }
            if (oversized > 0) {
                setErrorMessage(
                    oversized === 1
                        ? "Une image ignorée : elle fait plus de 10 Mo."
                        : `${oversized} images ignorées : elles font plus de 10 Mo.`
                );
                setErrorVisible(true);
            }
            if (accepted.length > 0) {
                setImages((prev) =>
                    [...prev, ...accepted].slice(0, MAX_IMAGES)
                );
            }
        } catch (error) {
            setErrorMessage(
                "Erreur lors de la sélection des images. Veuillez réessayer."
            );
            setErrorVisible(true);
            console.error("Erreur lors de la récupération des images:", error);
        }
    };

    const removeImage = (index: number) => {
        setImages((prev) => prev.filter((_, i) => i !== index));
    };

    // Envoi du formulaire
    const handleSubmit = async () => {
        if (isLoading) return; // Si déjà en cours de chargement, on ne fait rien
        setLoading(true);
        try {
            //On vérifie si le champ de description est rempli
            if (!description) {
                setErrorMessage("Veuillez remplir le champ de description.");
                setErrorVisible(true);
                return;
            }
            //On récupère le nom de l'utilisateur
            const usernameValue = username || settings.username || "Anonyme";

            // Infos de l'issue
            const title = `${
                isSuggestion ? "Suggestion" : "Problème"
            } de ${usernameValue}`;

            // Cas d'un problème
            let bodyContent = `
**Description du problème :**
${description}

**Étapes pour reproduire le comportement :**
${reproductionSteps}

${
    additionnalData
        ? `**Informations sur l'appareil :**
${Device.manufacturer}: ${Device.modelName} (${Device.osName} ${Device.osVersion})

`
        : ""
}
**Nom de l'utilisateur :**
${usernameValue}`;
            // Cas d'une suggestion
            if (isSuggestion) {
                bodyContent = `
**Vos suggestions ou messages :**
${description}

**Nom de l'utilisateur :**
${usernameValue}
        `;
            }

            // Créer l'issue sur GitHub

            const response = await fetch(`${API_BASE_URL}/github`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    title,
                    body: bodyContent,
                    // `image` conservé pour la compatibilité du backend,
                    // `images` ajouté pour les captures multiples
                    image: images[0] ?? "",
                    images,
                    labels: [`${isSuggestion ? "suggestion" : "bug"}`],
                    assignees: ["dd060606", "BreizhHardware"]
                })
            });
            const data = await response.json();
            if (!response.ok) {
                //On remonte le message du backend plutôt qu'un simple code HTTP
                const serverError =
                    data?.error || data?.message || `HTTP ${response.status}`;
                throw new Error(serverError);
            }

            // Succès
            setSuccessVisible(true);
            console.log("Issue envoyée:", data);
            //On réinitialise les champs
            setDescription("");
            setReproductionSteps("");
            setImages([]);
            setIsSuggestion(false);
            setAdditionnalData(true);
            setInfoVisible(false);
            setErrorVisible(false);
        } catch (error) {
            setErrorMessage("Impossible de créer l'issue: " + error);
            setErrorVisible(true);
            console.error("Impossible de créer l'issue:", error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Page
            style={styles.container}
            scrollable={true}
            keyboardDismissMode="on-drag"
        >
            <PageHeader
                title="Signaler un problème"
                returnTo="Profil"
            ></PageHeader>
            <View style={styles.responsiveContainer}>
                <Text style={styles.paragraph}>
                    Décrivez le problème rencontré ou la suggestion à apporter
                    à l&apos;application
                    <Bold> Studysen.</Bold>
                </Text>
            </View>

            {/* Type de signalement : problème (défaut) ou suggestion */}
            <View style={styles.switchRow}>
                <Text style={styles.subtitle}>C&apos;est une suggestion</Text>
                <Switch
                    checked={isSuggestion}
                    onCheckedChange={setIsSuggestion}
                    accessibilityLabel="C'est une suggestion"
                />
            </View>
            <View>
                <Text style={styles.subtitle}>
                    Votre {isSuggestion ? "suggestion" : "problème"}
                </Text>
                <Input
                    textInputStyle={styles.input}
                    placeholder="Décrivez votre problème ou suggestion ici."
                    value={description}
                    onChangeText={setDescription}
                    numberOfLines={5}
                    multiline
                />
            </View>
            {/* Si problème, on affiche le champ pour les étapes de reproduction */}
            {!isSuggestion && (
                <View>
                    <Text style={styles.subtitle}>Étapes de reproduction</Text>
                    <Input
                        textInputStyle={styles.input}
                        placeholder="Décrivez étapes par étapes comment faire pour reproduire ce problème."
                        value={reproductionSteps}
                        onChangeText={setReproductionSteps}
                        numberOfLines={5}
                        multiline
                    />
                    <Text style={styles.subtitle}>Captures d&apos;écran</Text>
                    {/* Aperçus des images ajoutées : un appui ouvre la visionneuse */}
                    {images.length > 0 && (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.previewRow}
                        >
                            {images.map((image, index) => (
                                <View
                                    key={index}
                                    style={styles.previewWrapper}
                                >
                                    <AnimatedPressable
                                        onPress={() => setPreviewIndex(index)}
                                        accessibilityLabel={`Voir la capture ${index + 1}`}
                                    >
                                        <Image
                                            source={{
                                                uri: `data:image/jpeg;base64,${image}`
                                            }}
                                            style={styles.preview}
                                        />
                                    </AnimatedPressable>
                                    <AnimatedPressable
                                        onPress={() => removeImage(index)}
                                        style={styles.previewRemove}
                                        hitSlop={8}
                                        accessibilityLabel={`Retirer la capture ${index + 1}`}
                                    >
                                        <MaterialIcons
                                            name="close"
                                            size={14}
                                            color={colors.primaryForeground}
                                        />
                                    </AnimatedPressable>
                                </View>
                            ))}
                        </ScrollView>
                    )}
                    {images.length < MAX_IMAGES && (
                        <AnimatedPressable
                            onPress={pickImages}
                            style={styles.infoButton}
                        >
                            <MaterialIcons
                                name="insert-photo"
                                size={24}
                                color={colors.foreground}
                            />
                            <Text>
                                {images.length > 0
                                    ? "Ajouter une autre capture"
                                    : "Ajouter une capture d'écran"}
                            </Text>
                        </AnimatedPressable>
                    )}
                </View>
            )}
            {/* Informations complémentaires */}
            <View>
                <View style={styles.subtitleRow}>
                    <Text style={styles.subtitle}>
                        Informations supplémentaires
                    </Text>
                    <AnimatedPressable
                        onPress={() => setInfoVisible(true)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="En savoir plus"
                    >
                        <Icon
                            as={Info}
                            size={18}
                            className="text-muted-foreground"
                        />
                    </AnimatedPressable>
                </View>

                {/* Si settings.username est vide, on rajoute un champs pour que l'utilisateur puisse entrer son nom avec un message expliquant que c’est pour nous faciliter la vie pour les contacter afin de reproduire le bug plus facilement*/}
                {!settings.username && (
                    <>
                        <Text style={styles.paragraph}>
                            <Bold>Important :</Bold> Votre nom et prénom
                            n&apos;a pas pu être récupéré depuis les paramètres.
                            Veuillez le renseigner ci-dessous pour nous aider à
                            vous contacter si besoin.
                        </Text>
                        <Input
                            textInputStyle={[styles.input, styles.nameInput]}
                            placeholder="Votre nom et prénom"
                            value={username}
                            onChangeText={setUsername}
                            numberOfLines={1}
                            multiline={false}
                        />
                    </>
                )}

                <Text style={styles.paragraph}>
                    Pour <Bold>mieux identifier</Bold> le problème, lors de
                    l&apos;envoi du formulaire, Studysen
                    <Bold> peut</Bold> collecter des
                    <Bold> données supplémentaires.</Bold>
                </Text>
                <Pressable
                    style={styles.checkboxRow}
                    onPress={() => setAdditionnalData(!additionnalData)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: additionnalData }}
                    accessibilityLabel="J'accepte que des données supplémentaires soient récoltées"
                >
                    <Checkbox
                        checked={additionnalData}
                        onCheckedChange={setAdditionnalData}
                    />
                    <Text style={styles.checkboxLabel}>
                        J&apos;accepte que des données supplémentaires soient
                        récoltées.
                    </Text>
                </Pressable>
            </View>
            {/* Envoi : icône seule, à droite comme un envoi de message */}
            <Button
                size="icon"
                onPress={handleSubmit}
                disabled={isLoading}
                style={styles.sendButton}
                accessibilityLabel="Envoyer le signalement"
            >
                {isLoading ? (
                    <ActivityIndicator
                        size="small"
                        color={colors.primaryForeground}
                    />
                ) : (
                    <Icon as={Send} className="text-primary-foreground" />
                )}
            </Button>

            {/* Visionneuse plein écran d'une capture */}
            <Modal
                visible={previewIndex !== null}
                transparent={false}
                animationType="fade"
                onRequestClose={() => setPreviewIndex(null)}
            >
                <Pressable
                    style={styles.viewerBackdrop}
                    onPress={() => setPreviewIndex(null)}
                    accessibilityLabel="Fermer l'image"
                >
                    {previewIndex !== null && (
                        <Image
                            source={{
                                uri: `data:image/jpeg;base64,${images[previewIndex]}`
                            }}
                            style={styles.viewerImage}
                            resizeMode="contain"
                        />
                    )}
                    <AnimatedPressable
                        onPress={() => setPreviewIndex(null)}
                        style={styles.viewerClose}
                        hitSlop={12}
                        accessibilityLabel="Fermer l'aperçu"
                    >
                        <Icon as={X} className="text-white" size={28} />
                    </AnimatedPressable>
                </Pressable>
            </Modal>
            {/* Modal d'informations sur les données supplémentaires */}
            <Sheet
                visible={infoVisible}
                setVisible={setInfoVisible}
                sheetStyle={styles.infoSheetContainer}
            >
                <Text style={styles.infoTitle}>
                    Quelles données sont collectées
                </Text>
                <Text style={styles.paragraph}>
                    Lors de l’envoi du formulaire sont collectées : des
                    informations liées à la <Bold>version</Bold> de
                    l’application, la <Bold>taille de l’écran</Bold>, la
                    <Bold> marque/type</Bold> d’appareil.
                </Text>
                <Text style={styles.paragraph}>
                    Envoyer ces données est <Bold>facultatif</Bold> et
                    <Bold> anonyme</Bold>.
                </Text>
                <Text style={styles.infoTitle}>
                    Pourquoi sont-elles collectées
                </Text>
                <Text style={styles.paragraph}>
                    Dans l’objectif de mieux comprendre
                    <Bold> l’origine du problème</Bold> et d’y apporter
                    <Bold> une solution appropriée</Bold>.
                </Text>
            </Sheet>
            {/* Modal d'erreur */}
            <ErrorModal
                visible={errorVisible}
                message={errorMessage}
                setVisible={(visible) => setErrorVisible(visible)}
            />
            {/* Modal de succès */}
            <SuccessModal
                visible={successVisible}
                message={"Votre message a bien été envoyé."}
                setVisible={(visible) => setSuccessVisible(visible)}
            />
        </Page>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            gap: 25,
            paddingBottom: 50
        },
        responsiveContainer: {
            width: "100%",
            alignSelf: "center",
            gap: 10,
            maxWidth: getResponsiveMaxWidth()
        },
        //Sections
        sectionTitle: {
            ...textStyle("title")
        },
        subtitle: {
            ...textStyle("subtitle"),
            color: colors.foreground,
            marginBottom: 6,
            marginTop: 16
        },
        // Sous-titre suivi d'une icône d'info sur la même ligne
        subtitleRow: {
            flexDirection: "row",
            alignItems: "center",
            gap: 8
        },
        contentView: {
            flex: 1
        },
        scrollContainer: {
            width: "100%"
        },
        //Style de texte (justifié comme la page À propos)
        paragraph: {
            ...textStyle("body"),
            color: colors.foreground,
            marginTop: 10,
            textAlign: "justify"
        },
        input: {
            fontSize: 16,
            height: 100
        },
        nameInput: {
            height: 50
        },
        //Boutons
        // Ligne switch : libellé à gauche, interrupteur à droite
        switchRow: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 16
        },
        // Pilule à contour, 44 pt
        infoButton: {
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 16,
            minHeight: 44,
            borderRadius: radius.full,
            marginTop: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: 10,
            alignSelf: "flex-start"
        },
        // Aperçus des captures
        previewRow: {
            flexDirection: "row",
            gap: 10,
            marginTop: 10
        },
        previewWrapper: {
            position: "relative"
        },
        preview: {
            width: 96,
            height: 96,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.border
        },
        previewRemove: {
            position: "absolute",
            top: -6,
            right: -6,
            width: 22,
            height: 22,
            borderRadius: radius.full,
            backgroundColor: colors.primary,
            alignItems: "center",
            justifyContent: "center"
        },
        checkboxRow: {
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginTop: 16,
            minHeight: 44
        },
        checkboxLabel: {
            ...textStyle("bodySmall"),
            color: colors.foreground,
            flex: 1
        },
        sendButton: {
            alignSelf: "flex-end",
            marginTop: 10
        },
        // Visionneuse plein écran
        viewerBackdrop: {
            flex: 1,
            backgroundColor: "black",
            justifyContent: "center",
            alignItems: "center"
        },
        viewerImage: {
            width: "100%",
            height: "100%"
        },
        viewerClose: {
            position: "absolute",
            top: 48,
            right: 20,
            padding: 8
        },
        //Styles pour le modal d'informations
        infoSheetContainer: {
            alignItems: "flex-start",
            padding: 20,
            gap: 20
        },
        infoTitle: {
            ...textStyle("title"),
            color: colors.foreground
        }
    });
