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
import { useStudentInfo } from "@/hooks/useStudentInfo";
import { appVersionLabel } from "@/services/appUpdates";
import useProfileStore from "@/stores/profileStore";
import {
    buildReportIssue,
    currentAppVersion,
    TITLE_MAX_LENGTH
} from "@/utils/reportIssue";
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
    // Promo seulement : le nom de l'étudiant n'est jamais envoyé
    const { promo, promoSource } = useStudentInfo();
    const registrationGroups = useProfileStore(
        (state) => state.registrationGroups
    );
    // Version et mise à jour installée : « 1.9.0 (3f8a2c1d) »
    const appVersion = appVersionLabel(currentAppVersion());
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [isSuggestion, setIsSuggestion] = useState<boolean>(false);
    const [title, setTitle] = useState<string>("");
    const [description, setDescription] = useState<string>("");
    // Champs obligatoires restés vides au dernier envoi (erreur sous le champ)
    const [missing, setMissing] = useState<{
        title: boolean;
        description: boolean;
    }>({ title: false, description: false });
    const [reproductionSteps, setReproductionSteps] = useState<string>("");
    const [additionnalData, setAdditionnalData] = useState<boolean>(true);
    const [images, setImages] = useState<string[]>([]);
    // Index de l'image affichée en grand (null = visionneuse fermée)
    const [previewIndex, setPreviewIndex] = useState<number | null>(null);
    const [isLoading, setLoading] = useState<boolean>(false);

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
            // Titre et description obligatoires : erreur sous chaque champ vide
            const nextMissing = {
                title: !title.trim(),
                description: !description.trim()
            };
            setMissing(nextMissing);
            if (nextMissing.title || nextMissing.description) return;

            const issue = buildReportIssue({
                isSuggestion,
                title,
                description,
                reproductionSteps,
                promo,
                promoSource,
                registrationGroups,
                appVersion,
                device: additionnalData
                    ? `${Device.manufacturer}: ${Device.modelName} (${Device.osName} ${Device.osVersion})`
                    : null
            });

            // Créer l'issue sur GitHub

            const response = await fetch(`${API_BASE_URL}/github`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    title: issue.title,
                    body: issue.body,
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
            setTitle("");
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
            avoidKeyboard
            keyboardDismissMode="on-drag"
        >
            <PageHeader
                title="Signaler un problème"
                returnTo="Profil"
            ></PageHeader>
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
                <Text style={styles.subtitle}>Titre</Text>
                <Input
                    textInputStyle={[styles.input, styles.titleInput]}
                    placeholder={
                        isSuggestion
                            ? "Ex. : Ajouter un mode hors ligne…"
                            : "Ex. : Le planning reste vide…"
                    }
                    value={title}
                    onChangeText={(value) => {
                        setTitle(value);
                        if (missing.title && value.trim())
                            setMissing((m) => ({ ...m, title: false }));
                    }}
                    maxLength={TITLE_MAX_LENGTH}
                    numberOfLines={1}
                    multiline={false}
                    accessibilityLabel="Titre"
                    aria-invalid={missing.title}
                />
                {missing.title && (
                    <Text style={styles.fieldError} accessibilityRole="alert">
                        Donnez un titre à votre{" "}
                        {isSuggestion ? "suggestion" : "problème"}.
                    </Text>
                )}
            </View>
            <View>
                <Text style={styles.subtitle}>
                    Votre {isSuggestion ? "suggestion" : "problème"}
                </Text>
                <Input
                    textInputStyle={styles.input}
                    placeholder="Décrivez votre problème ou suggestion ici."
                    value={description}
                    onChangeText={(value) => {
                        setDescription(value);
                        if (missing.description && value.trim())
                            setMissing((m) => ({ ...m, description: false }));
                    }}
                    numberOfLines={5}
                    multiline
                    accessibilityLabel={`Votre ${isSuggestion ? "suggestion" : "problème"}`}
                    aria-invalid={missing.description}
                />
                {missing.description && (
                    <Text style={styles.fieldError} accessibilityRole="alert">
                        Décrivez votre{" "}
                        {isSuggestion ? "suggestion" : "problème"}.
                    </Text>
                )}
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
                                <View key={index} style={styles.previewWrapper}>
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
                                    : "Ajouter une capture"}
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

                {/* Envoyé avec chaque signalement : jamais le nom */}
                <Text style={styles.paragraph}>
                    Joint : promo{promo ? ` ${promo}` : ""}, version
                    {appVersion ? ` ${appVersion}` : ""}. Jamais votre nom.
                </Text>
                <Pressable
                    style={styles.checkboxRow}
                    onPress={() => setAdditionnalData(!additionnalData)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: additionnalData }}
                    accessibilityLabel="Joindre le modèle de mon téléphone"
                >
                    <Checkbox
                        checked={additionnalData}
                        onCheckedChange={setAdditionnalData}
                    />
                    <Text style={styles.checkboxLabel}>
                        Joindre le modèle de mon téléphone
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
                    Chaque signalement indique votre <Bold>promo</Bold> et la
                    <Bold> version</Bold> de Studysen. Votre nom n’est jamais
                    envoyé : le signalement devient une issue publique sur
                    GitHub.
                </Text>
                <Text style={styles.paragraph}>
                    Si vous l’acceptez, la <Bold>marque</Bold>, le
                    <Bold> modèle</Bold> et la version du système de votre
                    appareil sont ajoutés. C’est <Bold>facultatif</Bold>.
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
        titleInput: {
            height: 50
        },
        fieldError: {
            ...textStyle("bodySmall"),
            color: colors.error,
            marginTop: 6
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
