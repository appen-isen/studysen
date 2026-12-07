import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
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
    Keyboard,
    Platform,
    RefreshControl,
    ScrollView,
    TextInput,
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
    // Formulaire : le champ en cours de saisie reste visible au-dessus du clavier
    avoidKeyboard?: boolean;
    refreshControl?: React.ReactElement<
        React.ComponentProps<typeof RefreshControl>
    >;
}) {
    const colors = useColors();
    const pageStyles = useMemo(() => createPageStyles(colors), [colors]);
    // Dans les onglets : place pour le dock, qui se cache au défilement
    const dockSpace = useDockSpace();
    const onDockScroll = useDockScroll();
    const { scrollRef, scrollYRef, height } = useKeyboardAvoidance(
        props.avoidKeyboard === true
    );
    const contentStyle = [
        pageStyles.content,
        props.scrollable ? { flexGrow: 1 } : { flex: 1 },
        dockSpace > 0 && { paddingBottom: dockSpace + 16 },
        props.style,
        // Android : place sous le contenu pour pouvoir le faire défiler
        // au-dessus du clavier (iOS ajuste lui-même les marges)
        height > 0 && Platform.OS !== "ios" && { paddingBottom: height + 24 }
    ];
    return (
        <SafeAreaView
            style={pageStyles.container}
            // On exclut le bottom pour éviter le double padding avec la Bottom Tab Bar (SDK 54)
            edges={["top", "left", "right"]}
        >
            <ScrollView
                ref={scrollRef}
                automaticallyAdjustKeyboardInsets={props.avoidKeyboard}
                style={pageStyles.container}
                contentContainerStyle={contentStyle}
                scrollEnabled={props.scrollable}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={props.keyboardDismissMode}
                refreshControl={props.refreshControl}
                onScroll={
                    dockSpace > 0 || props.avoidKeyboard
                        ? (event) => {
                              scrollYRef.current =
                                  event.nativeEvent.contentOffset.y;
                              if (dockSpace > 0) onDockScroll(event);
                          }
                        : undefined
                }
                scrollEventThrottle={16}
            >
                {props.children}
            </ScrollView>
        </SafeAreaView>
    );
}

// Marge entre le bas du champ et le haut du clavier
const KEYBOARD_GAP = 24;

// Quand le clavier s'ouvre (ou change de taille), fait défiler la page pour
// que le champ en cours de saisie apparaisse au-dessus du clavier.
function useKeyboardAvoidance(enabled: boolean) {
    const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
    // Position de défilement actuelle (mise à jour par onScroll)
    const scrollYRef = useRef(0);
    const [height, setHeight] = useState(0);
    useEffect(() => {
        if (!enabled) return;
        const showEvent =
            Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
        const hideEvent =
            Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
        let timer: ReturnType<typeof setTimeout> | undefined;
        const reveal = (keyboardTop: number) => {
            const input = TextInput.State.currentlyFocusedInput();
            if (!input || !scrollRef.current) return;
            input.measureInWindow((_x, y, _width, inputHeight) => {
                const overlap = y + inputHeight + KEYBOARD_GAP - keyboardTop;
                // Champ trop haut : on le garde en haut de l'écran visible
                const maxScroll = Math.max(0, y - 120);
                const delta = Math.min(overlap, maxScroll);
                if (delta > 0) {
                    scrollRef.current?.scrollTo({
                        y: scrollYRef.current + delta,
                        animated: true
                    });
                }
            });
        };
        const show = Keyboard.addListener(showEvent, (event) => {
            setHeight(event.endCoordinates.height);
            // Après l'ajustement des marges (iOS) ou du contenu (Android)
            clearTimeout(timer);
            timer = setTimeout(
                () => reveal(event.endCoordinates.screenY),
                Platform.OS === "ios" ? 250 : 50
            );
        });
        const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
        return () => {
            clearTimeout(timer);
            show.remove();
            hide.remove();
        };
    }, [enabled]);
    return { scrollRef, scrollYRef, height };
}

type PageHeaderProps = {
    title: string;
    returnTo?: string;
    // Retour vers une page précise (entre onglets, « retour » mène à l'accueil)
    onBack?: () => void;
    children?: ReactNode;
};

export function PageHeader({
    title,
    returnTo,
    onBack,
    children
}: PageHeaderProps) {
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
                            setTimeout(
                                onBack ??
                                    // Sans page précédente (app rouverte sur
                                    // cette page, onglet...) : retour à l'accueil
                                    (() =>
                                        router.canGoBack()
                                            ? router.back()
                                            : router.navigate("/")),
                                200
                            ); // Délai de 200ms pour l'animation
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
