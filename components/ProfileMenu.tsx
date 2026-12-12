import { AnimatedPressable } from "@/components/Buttons";
import { AppIcon, type AppIconName } from "@/components/icons";
import { Text } from "@/components/ui/text";
import { dimensions, duration, radius } from "@/constants/tokens";
import { useTheme } from "@/providers/ThemeProvider";
import { ConfirmModal } from "@/components/Modals";
import { ThemeButton } from "@/components/ThemePicker";
import { SantaHat, useFestiveDecorations } from "@/components/SantaHat";
import { DefaultAvatar } from "@/components/DefaultAvatar";
import { resolveAvatarKind } from "@/utils/avatar";
import { useLoginId, useStudentInfo } from "@/hooks/useStudentInfo";
import { logout } from "@/services/auth";
import { useStoreUpdate } from "@/hooks/useAppUpdate";
import useProfileStore from "@/stores/profileStore";
import useSettingsStore from "@/stores/settingsStore";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useRouter, type Href } from "expo-router";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ComponentType,
    type ReactNode
} from "react";
import {
    ActivityIndicator,
    Animated,
    BackHandler,
    Easing,
    Image,
    PanResponder,
    Platform,
    Pressable,
    StyleSheet,
    useAnimatedValue,
    useWindowDimensions,
    View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type MenuEntry = {
    icon: AppIconName;
    label: string;
    // Destination, ou action locale (déconnexion)
    href?: Href;
    action?: "logout";
    // Onglet (navigate) ou écran empilé (push)
    tab?: boolean;
    // Action sortante, affichée en rouge
    destructive?: boolean;
};

// Destinations principales : en haut (comme X)
const PRIMARY: MenuEntry[] = [
    { icon: "profile", label: "Profil", href: "/settings", tab: true },
    { icon: "school", label: "Mes notes", href: "/notes", tab: true },
    {
        icon: "unavailability",
        label: "Indisponibilités",
        href: "/absences"
    },
    { icon: "city", label: "Salles libres", href: "/free-rooms" },
    {
        icon: "international",
        label: "Moi à l'international",
        href: "/international",
        tab: true
    }
];

// Réglages, informations et compte : en bas, plus discrets
const SECONDARY: MenuEntry[] = [
    { icon: "settings", label: "Réglages", href: "/preferences" },
    { icon: "about", label: "À propos", href: "/credits" },
    {
        icon: "logout",
        label: "Déconnexion",
        action: "logout",
        destructive: true
    }
];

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

// Bord arrondi de la page décalée (comme X)
const PAGE_RADIUS = 28;

// Glissement horizontal : distance avant de prendre la main sur la page,
// part de la largeur ou vitesse qui suffisent pour basculer le panneau
const SWIPE_SLOP = 12;
const SWIPE_DISTANCE_RATIO = 0.3;
const SWIPE_VELOCITY = 0.5;

type Swipe = { dx: number; dy: number; vx?: number };

// Le geste est-il un glissement horizontal vers l'état opposé ?
// Fermé : vers la droite pour ouvrir. Ouvert : vers la gauche pour fermer.
export function isDrawerSwipe(isOpen: boolean, { dx, dy }: Swipe) {
    if (Math.abs(dx) < SWIPE_SLOP || Math.abs(dx) < Math.abs(dy) * 2) {
        return false;
    }
    return isOpen ? dx < 0 : dx > 0;
}

// Geste du panneau pour un état donné (recréé quand l'état change)
function createDrawerPanResponder(
    {
        isOpen,
        width,
        progress
    }: { isOpen: boolean; width: number; progress: Animated.Value },
    settle: (open: boolean) => void
) {
    return PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
            isDrawerSwipe(isOpen, gesture),
        onPanResponderMove: (_, gesture) =>
            progress.setValue(drawerProgressFor(isOpen, gesture.dx, width)),
        onPanResponderRelease: (_, gesture) =>
            settle(shouldDrawerOpen(isOpen, gesture, width)),
        onPanResponderTerminate: () => settle(isOpen)
    });
}

// Ouverture (0 → 1) qui suit le doigt
export function drawerProgressFor(isOpen: boolean, dx: number, width: number) {
    const offset = isOpen ? width + dx : dx;
    return Math.min(1, Math.max(0, offset / width));
}

// État final au lâcher : assez loin ou assez vite, sinon retour à l'état de départ
export function shouldDrawerOpen(
    isOpen: boolean,
    { dx, vx = 0 }: Swipe,
    width: number
) {
    const threshold = width * SWIPE_DISTANCE_RATIO;
    if (isOpen) return !(dx < -threshold || vx < -SWIPE_VELOCITY);
    return dx > threshold || vx > SWIPE_VELOCITY;
}

type SideDrawerContextValue = {
    isOpen: boolean;
    open: () => void;
    close: () => void;
};

const SideDrawerContext = createContext<SideDrawerContextValue | null>(null);

export function useSideDrawer(): SideDrawerContextValue {
    const context = useContext(SideDrawerContext);
    if (!context) {
        throw new Error(
            "useSideDrawer must be used inside <SideDrawerProvider>"
        );
    }
    return context;
}

// Photo WebAurion ; à défaut initiales, puis icône "profil" si le nom est inconnu,
// et aussi quand l'utilisateur choisit de masquer sa photo
export function UserAvatar({
    size = dimensions.avatar.md,
    hat = true
}: {
    size?: number;
    // false : jamais de bonnet de Noël (ex. accueil, où le logo en porte déjà un)
    hat?: boolean;
}) {
    const { colors } = useTheme();
    const photo = useProfileStore((state) => state.photo);
    const gender = useProfileStore((state) => state.gender);
    const hidePhoto = useSettingsStore(
        (state) => state.settings.hideProfilePhoto
    );
    const avatarStyle = useSettingsStore((state) => state.settings.avatarStyle);
    // Sans photo (ou photo masquée) : silhouette homme, femme ou neutre
    const kind = resolveAvatarKind(avatarStyle, gender);
    // Bonnet de Noël pendant les fêtes (réglage « Décorations de saison »)
    const festive = useFestiveDecorations() && hat;

    return (
        <View style={{ width: size, height: size }}>
            <View
                style={[
                    styles.avatar,
                    {
                        width: size,
                        height: size,
                        backgroundColor: colors.primary
                    }
                ]}
            >
                {photo && !hidePhoto ? (
                    <Image
                        source={{ uri: photo }}
                        style={{ width: size, height: size }}
                        resizeMode="cover"
                        accessibilityIgnoresInvertColors
                        accessible
                        accessibilityLabel="Photo de profil"
                    />
                ) : (
                    <View
                        accessible
                        accessibilityRole="image"
                        accessibilityLabel="Avatar par défaut"
                    >
                        <DefaultAvatar
                            kind={kind}
                            size={size}
                            background={colors.primary}
                            foreground={colors.primaryForeground}
                        />
                    </View>
                )}
            </View>
            {festive && <SantaHat size={size} />}
        </View>
    );
}

// Bouton avatar (en-tête) qui ouvre le panneau latéral
export function ProfileMenuButton({ hat = true }: { hat?: boolean } = {}) {
    const { open } = useSideDrawer();
    const { colors } = useTheme();
    // Pastille : une nouvelle version du store attend dans le menu
    const { isAvailable: updateReady } = useStoreUpdate();
    return (
        <Pressable
            onPress={open}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
                updateReady
                    ? "Ouvrir le menu du profil, mise à jour disponible"
                    : "Ouvrir le menu du profil"
            }
        >
            <UserAvatar hat={hat} />
            {updateReady && (
                <View
                    style={[
                        styles.updateBadge,
                        {
                            backgroundColor: colors.brand,
                            borderColor: colors.background
                        }
                    ]}
                />
            )}
        </Pressable>
    );
}

// Panneau sous la page : à l'ouverture, la page (dock compris) glisse vers la droite,
// son bord reste visible, arrondi et flouté ; un appui dessus referme le panneau.
export function SideDrawerProvider({ children }: { children: ReactNode }) {
    const { colors, isDark } = useTheme();
    const router = useRouter();
    const { width: screenWidth } = useWindowDimensions();
    const width = Math.min(320, Math.round(screenWidth * 0.82));
    const [isOpen, setOpen] = useState(false);
    const progress = useAnimatedValue(0);
    // Animation vers l'état demandé (bouton, appui sur la page, fin de geste)
    const animateTo = useCallback(
        (open: boolean) => {
            Animated.timing(progress, {
                toValue: open ? 1 : 0,
                duration: duration.slow,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true
            }).start();
        },
        [progress]
    );

    useEffect(() => {
        animateTo(isOpen);
    }, [isOpen, animateTo]);

    // Glisser vers la droite ouvre le panneau, vers la gauche le referme.
    // Capture seulement les gestes nettement horizontaux : défilement vertical
    // et appuis restent aux éléments de la page.
    const panResponder = useMemo(
        () =>
            createDrawerPanResponder({ isOpen, width, progress }, (open) => {
                // Animation explicite : l'état peut ne pas changer (geste trop court)
                animateTo(open);
                setOpen(open);
            }),
        [isOpen, width, progress, animateTo]
    );

    // Bouton retour Android : ferme le panneau au lieu de quitter l'écran
    useEffect(() => {
        if (!isOpen) return;
        const subscription = BackHandler.addEventListener(
            "hardwareBackPress",
            () => {
                setOpen(false);
                return true;
            }
        );
        return () => subscription.remove();
    }, [isOpen]);

    const value = useMemo(
        () => ({
            isOpen,
            open: () => setOpen(true),
            close: () => setOpen(false)
        }),
        [isOpen]
    );

    // Actions du compte (bas du panneau)
    const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);

    const navigateTo = (entry: MenuEntry) => {
        setOpen(false);
        const go = () => {
            if (entry.action === "logout") setLogoutConfirmVisible(true);
            else if (entry.href && entry.tab) router.navigate(entry.href);
            else if (entry.href) router.push(entry.href);
        };
        // Le panneau se referme d'abord : la fiche poussée ensuite
        // projette son flou sur l'écran en dessous, pas sur le voile du panneau
        setTimeout(go, isOpen ? duration.slow : 0);
    };

    return (
        <SideDrawerContext.Provider value={value}>
            <View
                {...panResponder.panHandlers}
                style={[styles.root, { backgroundColor: colors.background }]}
            >
                {/* Panneau : légère parallaxe et fondu, comme X */}
                <Animated.View
                    accessibilityViewIsModal={isOpen}
                    accessibilityElementsHidden={!isOpen}
                    importantForAccessibility={
                        isOpen ? "yes" : "no-hide-descendants"
                    }
                    style={[
                        styles.panel,
                        {
                            width,
                            pointerEvents: isOpen ? "auto" : "none",
                            opacity: progress,
                            transform: [
                                {
                                    translateX: progress.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [-width * 0.3, 0]
                                    })
                                }
                            ]
                        }
                    ]}
                >
                    <DrawerContent onNavigate={navigateTo} />
                </Animated.View>

                {/* Page courante : glisse de la largeur du panneau, suit le doigt */}
                <Animated.View
                    accessibilityElementsHidden={isOpen}
                    importantForAccessibility={
                        isOpen ? "no-hide-descendants" : "auto"
                    }
                    style={[
                        styles.page,
                        {
                            backgroundColor: colors.background,
                            borderColor: colors.border,
                            transform: [
                                {
                                    translateX: progress.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [0, width]
                                    })
                                }
                            ]
                        }
                    ]}
                >
                    {children}

                    {/* Bout de page flouté (voile en repli) ; un appui ferme */}
                    <Animated.View
                        style={[
                            styles.pageOverlay,
                            {
                                opacity: progress,
                                pointerEvents: isOpen ? "auto" : "none"
                            }
                        ]}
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
                        <Pressable
                            style={StyleSheet.absoluteFill}
                            onPress={() => setOpen(false)}
                            accessibilityRole="button"
                            accessibilityLabel="Fermer le menu"
                        />
                    </Animated.View>
                </Animated.View>
            </View>
            {/* Déconnexion, après confirmation */}
            <ConfirmModal
                visible={logoutConfirmVisible}
                message="Êtes-vous sûr de vouloir vous déconnecter ?"
                setVisible={setLogoutConfirmVisible}
                onConfirm={() => {
                    logout();
                    router.replace("/login");
                }}
            />
        </SideDrawerContext.Provider>
    );
}

function DrawerContent({
    onNavigate
}: {
    onNavigate: (entry: MenuEntry) => void;
}) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const username = useSettingsStore((state) => state.settings.username);
    // Onglet Profil dans le dock : pas de doublon dans le panneau
    const profileInDock = useSettingsStore(
        (state) => state.settings.profileInDock
    );
    const primaryEntries = profileInDock
        ? PRIMARY.filter((entry) => entry.href !== "/settings")
        : PRIMARY;
    const loginId = useLoginId();
    const { promo, campus } = useStudentInfo();
    // Nom WebAurion ; à défaut l'identifiant ENT (nom pas encore récupéré)
    const displayName = username || loginId || "Étudiant";

    return (
        <View
            style={[
                styles.content,
                {
                    paddingTop: insets.top,
                    paddingBottom: insets.bottom + 24
                }
            ]}
        >
            {/* Profil : avatar (notifications et thème à droite), nom, promo et campus */}
            <View style={styles.header}>
                <View style={styles.headerTop}>
                    <UserAvatar size={dimensions.avatar.lg} />
                    <View style={styles.headerActions}>
                        <Pressable
                            onPress={() =>
                                onNavigate({
                                    icon: "notifications",
                                    label: "Notifications",
                                    href: "/inbox"
                                })
                            }
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel="Notifications reçues"
                            style={[
                                styles.headerButton,
                                { borderColor: colors.border }
                            ]}
                        >
                            <AppIcon name="notifications" size={20} />
                        </Pressable>
                        <ThemeButton />
                    </View>
                </View>
                <View style={styles.identity}>
                    <Text variant="bodyBold" numberOfLines={1}>
                        {displayName}
                    </Text>
                    {/* Identifiant ENT, comme le @pseudo de X */}
                    {loginId && loginId !== displayName && (
                        <Text
                            variant="bodySmall"
                            tone="muted"
                            numberOfLines={1}
                        >
                            @{loginId}
                        </Text>
                    )}
                </View>
                <View style={styles.stats}>
                    {promo && (
                        <Text variant="bodySmall" tone="muted">
                            <Text variant="label">{promo}</Text> Promo
                        </Text>
                    )}
                    <Text variant="bodySmall" tone="muted">
                        <Text variant="label">{campus}</Text> Campus
                    </Text>
                </View>
            </View>

            {/* Destinations principales */}
            <View accessibilityRole="menu" style={styles.primaryList}>
                {primaryEntries.map((entry) => (
                    <MenuRow
                        key={entry.label}
                        entry={entry}
                        onPress={onNavigate}
                        primary
                    />
                ))}
            </View>

            {/* Réglages et informations, en bas */}
            <View style={styles.secondaryBlock}>
                {/* Nouvelle version sur les stores : visible jusqu'à son installation */}
                <UpdateButton />
                <View
                    style={[
                        styles.separator,
                        { backgroundColor: colors.border }
                    ]}
                />
                <View accessibilityRole="menu">
                    {SECONDARY.map((entry) => (
                        <MenuRow
                            key={entry.label}
                            entry={entry}
                            onPress={onNavigate}
                        />
                    ))}
                </View>
            </View>
        </View>
    );
}

// Bouton « Mettre à jour » : installe la nouvelle version publiée sur les stores
// (écran Google Play sur Android, page App Store sur iOS). Les mises à jour
// OTA, elles, s'appliquent seules et n'affichent rien.
function UpdateButton() {
    const { colors } = useTheme();
    const { isAvailable, isStarting: isApplying, start } = useStoreUpdate();
    if (!isAvailable) return null;
    return (
        <AnimatedPressable
            onPress={start}
            // 36 pt visibles, 44 pt de zone de toucher
            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            disabled={isApplying}
            scale={0.97}
            accessibilityRole="button"
            accessibilityLabel="Mettre à jour l'application"
            accessibilityHint={
                Platform.OS === "ios"
                    ? "Ouvre la page de Studysen sur l'App Store"
                    : "Installe la nouvelle version depuis Google Play"
            }
            accessibilityState={{ busy: isApplying, disabled: isApplying }}
            style={[styles.updateButton, { backgroundColor: colors.primary }]}
        >
            {isApplying ? (
                <ActivityIndicator color={colors.primaryForeground} />
            ) : (
                <AppIcon
                    name="update"
                    size={16}
                    color={colors.primaryForeground}
                />
            )}
            <Text variant="label" tone="onPrimary">
                {isApplying ? "Ouverture…" : "Mettre à jour"}
            </Text>
        </AnimatedPressable>
    );
}

// Ligne du menu : icône et libellé alignés, taille de texte par défaut de l'app
function MenuRow({
    entry,
    onPress,
    primary = false
}: {
    entry: MenuEntry;
    onPress: (entry: MenuEntry) => void;
    primary?: boolean;
}) {
    const { colors } = useTheme();
    return (
        <AnimatedPressable
            onPress={() => onPress(entry)}
            scale={0.97}
            accessibilityRole="menuitem"
            accessibilityLabel={entry.label}
        >
            <View style={[styles.row, primary && styles.primaryRow]}>
                <AppIcon
                    name={entry.icon}
                    size={primary ? 24 : 22}
                    color={entry.destructive ? colors.destructive : undefined}
                />
                <Text
                    variant={primary ? "bodyBold" : "body"}
                    tone={entry.destructive ? "destructive" : "default"}
                >
                    {entry.label}
                </Text>
            </View>
        </AnimatedPressable>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        overflow: "hidden"
    },
    avatar: {
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden"
    },
    panel: {
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0
    },
    page: {
        flex: 1,
        overflow: "hidden",
        borderTopLeftRadius: PAGE_RADIUS,
        borderBottomLeftRadius: PAGE_RADIUS,
        borderLeftWidth: StyleSheet.hairlineWidth
    },
    pageOverlay: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0
    },
    content: {
        flex: 1,
        paddingHorizontal: 24
    },
    header: {
        gap: 12
    },
    // Avatar à gauche, notifications et thème à droite (en haut du panneau)
    headerTop: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginTop: 16
    },
    // Notifications et thème, à droite de l'avatar
    headerActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    headerButton: {
        width: 44,
        height: 44,
        borderRadius: radius.full,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: "center",
        justifyContent: "center"
    },
    identity: {
        gap: 2
    },
    stats: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 16,
        rowGap: 4
    },
    primaryList: {
        marginTop: 24
    },
    // Icône et libellé sur une même ligne, centrés verticalement
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        minHeight: 48
    },
    primaryRow: {
        minHeight: 56,
        gap: 20
    },
    // Bloc secondaire poussé en bas du panneau
    secondaryBlock: {
        marginTop: "auto"
    },
    separator: {
        height: StyleSheet.hairlineWidth,
        marginBottom: 8
    },
    // Bouton plein, juste au-dessus des réglages
    // Pastille compacte, alignée à gauche (zone de toucher de 44 pt conservée)
    updateButton: {
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 36,
        borderRadius: radius.full,
        paddingHorizontal: 14,
        marginBottom: 12
    },
    // Pastille sur l'avatar de l'en-tête (même dessin que « nouveaux posts »)
    updateBadge: {
        position: "absolute",
        top: -2,
        right: -2,
        width: 12,
        height: 12,
        borderRadius: radius.full,
        borderWidth: 2
    }
});
