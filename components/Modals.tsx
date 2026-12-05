import {
    Modal,
    View,
    StyleSheet,
    TouchableWithoutFeedback,
    TouchableOpacity
} from "react-native";
import { Text } from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ReactNode, useMemo } from "react";
import {
    Check,
    CircleCheck,
    CircleHelp,
    CircleX,
    type LucideIcon
} from "lucide-react-native";
import { cn } from "@/lib/utils";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { MaterialIcons } from "@expo/vector-icons";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { dimensions, radius } from "@/constants/tokens";

type ModalProps = {
    visible: boolean;
    setVisible: (visible: boolean) => void;
    children?: ReactNode;
    modalBoxStyle?: object;
};

type PopupModalProps = ModalProps & {
    message: string;
    onConfirm?: () => void;
};

type DropdownProps = ModalProps & {
    options: string[];
    setSelectedItem: (item: string) => void;
    selectedItem: string;
    // Titre optionnel affiché en haut de la modale
    title?: string;
    // Icône optionnelle affichée à gauche de chaque option
    icon?: keyof typeof MaterialIcons.glyphMap;
};

function ModalBase(props: ModalProps) {
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <Modal
            animationType="fade"
            transparent={true}
            visible={props.visible}
            onRequestClose={() => props.setVisible(false)}
            // iOS/iPad: autoriser toutes les orientations pour éviter un basculement forcé en portrait
            supportedOrientations={[
                "portrait",
                "portrait-upside-down",
                "landscape",
                "landscape-left",
                "landscape-right"
            ]}
            presentationStyle="overFullScreen"
        >
            <View style={styles.modalOverlay}>
                {/* Overlay pour fermer la modal en cliquant à l'extérieur */}
                <TouchableWithoutFeedback
                    onPress={() => props.setVisible(false)}
                >
                    <View style={styles.modalBackground} />
                </TouchableWithoutFeedback>

                {/* Contenu de la modal */}
                <View style={[styles.modalContent, props.modalBoxStyle]}>
                    {props.children}
                </View>
            </View>
        </Modal>
    );
}

// Contenu commun des petites fenêtres : icône centrée en haut, titre
// facultatif, puis message centré (pas d'icône calée dans un coin)
function PopupMessage({
    icon,
    iconClassName,
    title,
    message
}: {
    icon: LucideIcon;
    iconClassName?: string;
    title?: string;
    message: string;
}) {
    return (
        <View className="w-full items-center gap-3">
            <Icon as={icon} className={cn("size-9", iconClassName)} />
            {!!title && (
                <Text variant="subtitle" accessibilityRole="header">
                    {title}
                </Text>
            )}
            <Text variant="body" tone="muted" style={{ textAlign: "center" }}>
                {message}
            </Text>
        </View>
    );
}

// Modal d'erreur
export function ErrorModal(props: PopupModalProps) {
    return (
        <ModalBase setVisible={props.setVisible} visible={props.visible}>
            <PopupMessage
                icon={CircleX}
                iconClassName="text-destructive"
                title="Erreur"
                message={props.message}
            />
            <Button className="mt-6" onPress={() => props.setVisible(false)}>
                <Text>OK</Text>
            </Button>
        </ModalBase>
    );
}

// Modal de succès (icône verte)
export function SuccessModal(props: PopupModalProps) {
    return (
        <ModalBase setVisible={props.setVisible} visible={props.visible}>
            <PopupMessage
                icon={CircleCheck}
                iconClassName="text-success"
                title="Succès"
                message={props.message}
            />
            <Button className="mt-6" onPress={() => props.setVisible(false)}>
                <Text>OK</Text>
            </Button>
        </ModalBase>
    );
}

// Modal de confirmation : icône au centre, la question, puis les deux choix
export function ConfirmModal(props: PopupModalProps) {
    return (
        <ModalBase setVisible={props.setVisible} visible={props.visible}>
            <PopupMessage
                icon={CircleHelp}
                iconClassName="text-foreground"
                message={props.message}
            />
            <View className="mt-6 w-full flex-row items-center justify-center gap-3">
                <Button
                    variant="outline"
                    onPress={() => props.setVisible(false)}
                >
                    <Text>Annuler</Text>
                </Button>
                <Button
                    onPress={() => {
                        props.setVisible(false);
                        // Appel de la fonction de confirmation
                        props.onConfirm && props.onConfirm();
                    }}
                >
                    <Text>Confirmer</Text>
                </Button>
            </View>
        </ModalBase>
    );
}

// Sélecteur de choix
export function Dropdown(props: DropdownProps) {
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const handleOptionPress = (item: string) => {
        props.setSelectedItem(item);
        props.setVisible(false);
    };

    return (
        <ModalBase
            setVisible={props.setVisible}
            visible={props.visible}
            modalBoxStyle={props.modalBoxStyle}
        >
            {props.title && (
                <Text variant="title" className="mb-3 text-center">
                    {props.title}
                </Text>
            )}
            {/* Liste des options */}
            <View style={styles.optionList}>
                {props.options.map((item) => {
                    const selected = props.selectedItem === item;
                    return (
                        <TouchableOpacity
                            key={item}
                            style={[
                                styles.optionRow,
                                selected && styles.optionRowSelected
                            ]}
                            onPress={() => handleOptionPress(item)}
                        >
                            <View style={styles.optionRowLeft}>
                                {props.icon && (
                                    <MaterialIcons
                                        name={props.icon}
                                        style={[
                                            styles.optionIcon,
                                            selected &&
                                                styles.optionIconSelected
                                        ]}
                                    />
                                )}
                                <Text
                                    variant={
                                        selected ? "bodyBold" : "bodyMedium"
                                    }
                                >
                                    {item}
                                </Text>
                            </View>
                            {selected && (
                                <Icon
                                    as={Check}
                                    size={22}
                                    className="text-foreground"
                                />
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>
        </ModalBase>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        //ModalBase
        modalOverlay: {
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.5)",
            justifyContent: "center",
            alignItems: "center"
        },
        // Boîte de dialogue : fond du thème, bordure fine, angles arrondis
        modalContent: {
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            width: "90%",
            maxWidth: getResponsiveMaxWidth(),
            backgroundColor: colors.background,
            borderWidth: dimensions.borderWidth.thin,
            borderColor: colors.border,
            borderRadius: radius.lg,
            padding: 24
        },
        modalBackground: {
            position: "absolute",
            inset: 0
        },
        // Liste d'options (modale de thème, sélecteur de campus, etc.)
        optionList: {
            width: "100%"
        },
        optionRow: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: dimensions.touchTarget.ios + 4,
            paddingHorizontal: 12,
            borderRadius: radius.sm
        },
        optionRowSelected: {
            backgroundColor: colors.surface
        },
        optionRowLeft: {
            flexDirection: "row",
            alignItems: "center",
            gap: 14
        },
        optionIcon: {
            fontSize: 22,
            color: colors.muted
        },
        optionIconSelected: {
            color: colors.foreground
        }
    });
