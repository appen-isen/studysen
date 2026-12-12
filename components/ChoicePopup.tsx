import type { ComponentType } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Check } from "lucide-react-native";
import { AppIcon, type AppIconName } from "@/components/icons";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";

type BlurProps = { intensity: number; tint: "light" | "dark"; style: object };

// Flou iOS (expo-blur) seulement si le module natif est présent dans le client :
// sinon (client pas encore reconstruit, Android) on garde un voile, sans planter
export const NativeBlur: ComponentType<BlurProps> | null =
    Platform.OS === "ios" && requireOptionalNativeModule("ExpoBlur")
        ? // Chargement différé volontaire : un import statique planterait sans le module natif
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-blur").BlurView
        : null;

// Fond flouté plein écran ; un appui referme (sans onPress : fond seul)
export function BlurBackdrop({
    onPress,
    label
}: {
    onPress?: () => void;
    label?: string;
}) {
    const { colors, isDark } = useTheme();
    return (
        <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onPress}
            disabled={!onPress}
            accessible={!!onPress}
            accessibilityRole={onPress ? "button" : undefined}
            accessibilityLabel={onPress ? label : undefined}
        >
            {NativeBlur ? (
                <NativeBlur
                    intensity={30}
                    tint={isDark ? "dark" : "light"}
                    style={StyleSheet.absoluteFill}
                />
            ) : (
                <View
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: colors.background, opacity: 0.75 }
                    ]}
                />
            )}
        </Pressable>
    );
}

export type Choice<T extends string> = {
    value: T;
    label: string;
    description?: string;
    icon?: AppIconName;
    // Pastille de couleur à la place de l'icône (ex. couleur d'accentuation)
    swatch?: string;
};

type ChoicePopupProps<T extends string> = {
    visible: boolean;
    title: string;
    choices: Choice<T>[];
    value: T;
    onSelect: (value: T) => void;
    onClose: () => void;
    // Ligne d'explication sous le titre
    message?: string;
    // Choix obligatoire : ni le fond ni le bouton retour ne ferment la fenêtre
    required?: boolean;
};

// Petite fenêtre de choix sur fond flouté : un appui sur une option la choisit et ferme
export function ChoicePopup<T extends string>({
    visible,
    title,
    choices,
    value,
    onSelect,
    onClose,
    message,
    required = false
}: ChoicePopupProps<T>) {
    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={required ? () => {} : onClose}
        >
            {required ? (
                <BlurBackdrop />
            ) : (
                <BlurBackdrop onPress={onClose} label="Fermer" />
            )}
            <View
                pointerEvents="box-none"
                className="flex-1 items-center justify-center px-6"
            >
                <View
                    accessibilityViewIsModal
                    className="w-full max-w-sm gap-1 rounded-2xl border border-border bg-background p-2"
                >
                    <View className="px-3 pb-1 pt-2">
                        <Text variant="subtitle" accessibilityRole="header">
                            {title}
                        </Text>
                        {!!message && (
                            <Text variant="bodySmall" tone="muted">
                                {message}
                            </Text>
                        )}
                    </View>
                    <View accessibilityRole="radiogroup">
                        {choices.map((choice) => {
                            const selected = choice.value === value;
                            return (
                                <Pressable
                                    key={choice.value}
                                    onPress={() => {
                                        onSelect(choice.value);
                                        onClose();
                                    }}
                                    accessibilityRole="radio"
                                    accessibilityState={{ checked: selected }}
                                    className="min-h-14 flex-row items-center gap-3 rounded-xl px-3 active:bg-accent"
                                >
                                    {choice.icon && (
                                        <AppIcon name={choice.icon} size={22} />
                                    )}
                                    {choice.swatch && (
                                        <View
                                            className="size-6 rounded-full border border-border"
                                            style={{
                                                backgroundColor: choice.swatch
                                            }}
                                        />
                                    )}
                                    <View className="flex-1">
                                        <Text
                                            variant={
                                                selected ? "bodyBold" : "body"
                                            }
                                        >
                                            {choice.label}
                                        </Text>
                                        {!!choice.description && (
                                            <Text
                                                variant="bodySmall"
                                                tone="muted"
                                            >
                                                {choice.description}
                                            </Text>
                                        )}
                                    </View>
                                    {selected && (
                                        <Icon
                                            as={Check}
                                            className="size-5 text-foreground"
                                        />
                                    )}
                                </Pressable>
                            );
                        })}
                    </View>
                </View>
            </View>
        </Modal>
    );
}
