import { ReactNode, useMemo } from "react";
import { Text } from "@/components/Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { AnimatedPressable } from "./Buttons";
import { MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { getResponsivePadding } from "@/utils/responsive";
import { dimensions, radius, textStyle } from "@/constants/tokens";
import {
    RefreshControl,
    ScrollView,
    View,
    StyleSheet,
    type StyleProp,
    type ViewStyle
} from "react-native";
import { useDockSpace } from "./FloatingDock";
import { useDockScroll } from "@/hooks/useDockScroll";

export function Page(props: {
    children?: ReactNode;
    style?: StyleProp<ViewStyle>;
    scrollable?: boolean;
    keyboardDismissMode?: "none" | "on-drag" | "interactive";
    refreshControl?: React.ReactElement<
        React.ComponentProps<typeof RefreshControl>
    >;
}) {
    const colors = useColors();
    const pageStyles = useMemo(() => createPageStyles(colors), [colors]);
    // Dans les onglets : place pour le dock, qui se cache au défilement
    const dockSpace = useDockSpace();
    const onDockScroll = useDockScroll();
    const contentStyle = [
        pageStyles.content,
        props.scrollable ? { flexGrow: 1 } : { flex: 1 },
        dockSpace > 0 && { paddingBottom: dockSpace + 16 },
        props.style
    ];
    return (
        <SafeAreaView
            style={pageStyles.container}
            // On exclut le bottom pour éviter le double padding avec la Bottom Tab Bar (SDK 54)
            edges={["top", "left", "right"]}
        >
            <ScrollView
                style={pageStyles.container}
                contentContainerStyle={contentStyle}
                scrollEnabled={props.scrollable}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={props.keyboardDismissMode}
                refreshControl={props.refreshControl}
                onScroll={dockSpace > 0 ? onDockScroll : undefined}
                scrollEventThrottle={16}
            >
                {props.children}
            </ScrollView>
        </SafeAreaView>
    );
}

type PageHeaderProps = {
    title: string;
    returnTo?: string;
    children?: ReactNode;
};

export function PageHeader({ title, returnTo, children }: PageHeaderProps) {
    const router = useRouter();
    const colors = useColors();
    const headerStyles = useMemo(() => createHeaderStyles(colors), [colors]);
    return (
        <View style={headerStyles.container}>
            <View style={headerStyles.titleGroup}>
            {/* Si on a un bouton de retour, on l'affiche à gauche du titre */}
            {returnTo !== undefined && (
                // Bouton retour : icône seule (le nom de la page précédente reste lu par l'accessibilité)
                <AnimatedPressable
                    style={headerStyles.returnButton}
                    onPress={() => {
                        setTimeout(() => router.back(), 200); // Délai de 200ms pour l'animation
                    }}
                    scale={0.9}
                    accessibilityRole="button"
                    accessibilityLabel={`Retour vers ${returnTo}`}
                >
                    <MaterialIcons
                        name="arrow-back"
                        size={22}
                        color={colors.foreground}
                    />
                </AnimatedPressable>
            )}
            <Text style={headerStyles.title}>{title}</Text>
            </View>
            {/* On affiche le contenu */}
            {children}
        </View>
    );
}

const createPageStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: colors.background
        },
        content: {
            paddingTop: 10,
            paddingBottom: 10,
            paddingInline: getResponsivePadding(),
            backgroundColor: colors.background,
            flexGrow: 1
        }
    });

const createHeaderStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            width: "100%",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 20
        },
        title: {
            ...textStyle("heading"),
            paddingBlock: 8,
            color: colors.foreground
        },
        // Bouton retour : pilule à contour, 44 pt minimum
        // Flèche retour et titre groupés à gauche
        titleGroup: {
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            flexShrink: 1
        },
        // Bouton retour : icône seule dans un cercle de 44 pt
        returnButton: {
            width: dimensions.touchTarget.ios,
            height: dimensions.touchTarget.ios,
            marginLeft: -10,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius.full
        }
    });
