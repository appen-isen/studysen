import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { ComponentType, ReactNode } from "react";
import useColors from "@/hooks/useColors";
import { useTheme } from "@/providers/ThemeProvider";
import { radius } from "@/constants/tokens";
import BottomSheet, { BottomSheetView } from "@gorhom/bottom-sheet";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { requireOptionalNativeModule } from "expo-modules-core";

type SheetProps = {
    visible: boolean;
    setVisible: (visible: boolean) => void;
    children?: ReactNode;
    sheetStyle?: object;
};

// Flou iOS (expo-blur) seulement si le module natif est présent dans le client :
// sinon (client pas encore reconstruit, Android) on garde un voile, sans planter
type BlurProps = {
    intensity: number;
    tint: "light" | "dark";
    style: object;
};
const NativeBlur: ComponentType<BlurProps> | null =
    Platform.OS === "ios" && requireOptionalNativeModule("ExpoBlur")
        ? // Chargement différé volontaire : un import statique planterait sans le module natif
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require("expo-blur").BlurView
        : null;

export function Sheet(props: SheetProps) {
    const colors = useColors();
    const { isDark } = useTheme();
    return (
        <Modal
            animationType="fade"
            transparent={true}
            visible={props.visible}
            onRequestClose={() => props.setVisible(false)}
            // iOS: éviter la rotation forcée en portrait lors de l'ouverture du Modal (iPad)
            supportedOrientations={[
                "portrait",
                "portrait-upside-down",
                "landscape",
                "landscape-left",
                "landscape-right"
            ]}
            // Assure une présentation qui respecte la transparence et limite les effets de rotation
            presentationStyle="overFullScreen"
        >
            <GestureHandlerRootView style={styles.overlay}>
                {/* Fond flouté comme à l'ouverture du panneau latéral
                (BlurView iOS, voile en repli) ; un appui ferme la feuille */}
                <Pressable
                    style={StyleSheet.absoluteFill}
                    onPress={() => props.setVisible(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Fermer"
                >
                    {NativeBlur ? (
                        <NativeBlur
                            intensity={24}
                            tint={isDark ? "dark" : "light"}
                            style={StyleSheet.absoluteFill}
                        />
                    ) : (
                        <View
                            style={[
                                StyleSheet.absoluteFill,
                                {
                                    backgroundColor: colors.background,
                                    opacity: 0.6
                                }
                            ]}
                        />
                    )}
                </Pressable>
                {/* La feuille monte depuis le bas de l'écran à l'ouverture
                et se referme en glissant vers le bas */}
                <BottomSheet
                    index={0}
                    animateOnMount
                    enablePanDownToClose
                    onClose={() => props.setVisible(false)}
                    backgroundStyle={{
                        backgroundColor: colors.background,
                        borderTopLeftRadius: radius.lg,
                        borderTopRightRadius: radius.lg
                    }}
                    handleIndicatorStyle={{ backgroundColor: colors.muted }}
                >
                    <BottomSheetView style={props.sheetStyle}>
                        {props.children}
                    </BottomSheetView>
                </BottomSheet>
            </GestureHandlerRootView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        position: "absolute",
        inset: 0
    }
});
