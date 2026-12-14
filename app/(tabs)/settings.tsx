import { useDockSpace } from "@/components/FloatingDock";
import { AppIcon, type AppIconName } from "@/components/icons";
import { UserAvatar } from "@/components/ProfileMenu";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import { radius } from "@/constants/tokens";
import { useDockScroll } from "@/hooks/useDockScroll";
import { useLoginId, useStudentInfo } from "@/hooks/useStudentInfo";
import { useTheme } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { useNotesStore } from "@/stores/webaurionStore";
import useAbsencesStore from "@/stores/absencesStore";
import { ConfirmModal } from "@/components/Modals";
import { logout } from "@/services/auth";
import { canJustify } from "@/utils/absences";
import {
    calculateAverage,
    filterNotesBySemesterNumber,
    getCurrentSemester,
    getStudentYear,
    isApprentice,
    groupNotesBySubject
} from "@/utils/notes";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { useRouter } from "expo-router";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Couverture : illustration des campus ISEN Ouest (1400 × 350, rapport 4:1).
// Pleine largeur, hauteur calculée : elle s'adapte à la taille du téléphone.
const COVER = require("@/assets/images/profile-cover.png");
const COVER_RATIO = 1400 / 350;
const AVATAR_SIZE = 84;

// Page Profil : couverture, avatar, identité, cartes (notes, absences, salles libres),
// puis réglages et déconnexion. La navigation globale reste dans le panneau latéral.
export default function ProfileScreen() {
    const router = useRouter();
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const dockSpace = useDockSpace();
    const onDockScroll = useDockScroll();
    const { username, promo, campus, schoolYear } = useStudentInfo();
    const loginId = useLoginId();
    const notes = useNotesStore((state) => state.notes);

    const hidePhoto = useSettingsStore(
        (state) => state.settings.hideProfilePhoto
    );
    const setSettings = useSettingsStore((state) => state.setSettings);

    // Moyenne générale et nombre de notes du semestre en cours
    const { average, gradeCount } = useMemo(() => {
        // Semestre en cours du cursus (S1 à S10), comme la page Mes notes
        const semester = getCurrentSemester(notes, {
            apprentice: isApprentice(promo, notes),
            year: getStudentYear(promo)
        });
        const semesterNotes = semester
            ? filterNotesBySemesterNumber(notes, semester)
            : [];
        return {
            average: calculateAverage(groupNotesBySubject(semesterNotes)),
            gradeCount: semesterNotes.reduce(
                (count, list) => count + list.notes.length,
                0
            )
        };
    }, [notes, promo]);

    // Absences à justifier (hors celles déjà envoyées à l'ISEN)
    const report = useAbsencesStore((state) => state.report);
    const submittedIds = useAbsencesStore((state) => state.submittedIds);
    const toJustify = useMemo(
        () =>
            (report?.absences ?? []).filter(
                (absence) =>
                    canJustify(absence) && !submittedIds.includes(absence.id)
            ).length,
        [report, submittedIds]
    );
    const [logoutVisible, setLogoutVisible] = useState(false);

    const displayName = username || loginId || "Étudiant";
    const goBack = () =>
        router.canGoBack() ? router.back() : router.navigate("/");

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            <ScrollView
                contentContainerStyle={{ paddingBottom: dockSpace + 24 }}
                onScroll={onDockScroll}
                scrollEventThrottle={16}
            >
                {/* Couverture : campus ISEN Ouest, pleine largeur, proportions conservées.
                Le bouton retour est posé dessus, comme sur X */}
                <View style={{ paddingTop: insets.top }}>
                    <Image
                        source={COVER}
                        style={styles.cover}
                        resizeMode="contain"
                        accessible
                        accessibilityLabel="ISEN Ouest : campus de Brest, Rennes, Nantes, Caen et Paris"
                    />
                    <Pressable
                        onPress={goBack}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel="Retour"
                        style={[styles.backButton, { top: insets.top + 8 }]}
                    >
                        <ChevronLeft
                            size={22}
                            color="#FFFFFF"
                            strokeWidth={2.5}
                        />
                    </Pressable>
                </View>

                <View
                    style={[styles.body, { maxWidth: getResponsiveMaxWidth() }]}
                >
                    {/* Avatar qui chevauche la couverture ; à sa droite, comme
                    le bouton "Edit profile" de X, le switch qui masque la photo */}
                    <View style={styles.avatarRow}>
                        <View
                            style={[
                                styles.avatarRing,
                                { borderColor: colors.background }
                            ]}
                        >
                            <UserAvatar size={AVATAR_SIZE} />
                        </View>
                        <View style={styles.photoToggle}>
                            <Text variant="bodySmall" tone="muted">
                                Masquer ma photo
                            </Text>
                            <Switch
                                checked={hidePhoto}
                                onCheckedChange={(checked) =>
                                    setSettings("hideProfilePhoto", checked)
                                }
                                hitSlop={8}
                                accessibilityLabel="Masquer ma photo de profil"
                            />
                        </View>
                    </View>

                    {/* Identité */}
                    <View style={styles.identity}>
                        <Text variant="title" numberOfLines={2}>
                            {displayName}
                        </Text>
                        {loginId && loginId !== displayName && (
                            <Text variant="body" tone="muted">
                                @{loginId}
                            </Text>
                        )}
                    </View>

                    {/* Promo, campus, année scolaire */}
                    <View style={styles.meta}>
                        <MetaItem
                            icon="school"
                            label={promo ?? "Étudiant ISEN"}
                        />
                        <MetaItem
                            icon="location"
                            label={`Campus de ${campus}`}
                        />
                        {schoolYear && (
                            <MetaItem icon="calendar" label={schoolYear} />
                        )}
                    </View>

                    {/* Chiffres, comme Following / Followers ; l'icône
                    "Mes notes" est à l'extrémité droite de la ligne */}
                    <Pressable
                        onPress={() => router.navigate("/notes")}
                        accessibilityRole="button"
                        accessibilityLabel={`Moyenne générale ${average}, ${gradeCount} notes. Ouvrir mes notes`}
                        style={styles.stats}
                    >
                        <Text variant="bodySmall" tone="muted">
                            <Text variant="label">{average}</Text> Moyenne
                        </Text>
                        <Text variant="bodySmall" tone="muted">
                            <Text variant="label">{gradeCount}</Text>{" "}
                            {gradeCount > 1 ? "Notes" : "Note"}
                        </Text>
                        <View style={styles.statsIcon}>
                            <AppIcon
                                name="school"
                                size={20}
                                color={colors.mutedForeground}
                            />
                        </View>
                    </Pressable>
                </View>

                {/* Cartes : l'essentiel à surveiller, chacune ouvre son écran */}
                <View
                    style={[
                        styles.body,
                        styles.cards,
                        { maxWidth: getResponsiveMaxWidth() }
                    ]}
                >
                    <InfoCard
                        icon="school"
                        title="Mes notes"
                        value={average}
                        detail={`${gradeCount} ${gradeCount > 1 ? "notes" : "note"} ce semestre`}
                        onPress={() => router.navigate("/notes")}
                    />
                    <InfoCard
                        icon="unavailability"
                        title="Absences"
                        value={report ? String(toJustify) : "–"}
                        detail={
                            !report
                                ? "Pas encore synchronisées"
                                : toJustify
                                  ? `À justifier${report.totalDuration ? ` · ${report.totalDuration} au total` : ""}`
                                  : "Rien à justifier"
                        }
                        highlight={toJustify > 0}
                        onPress={() => router.push("/absences")}
                    />
                    <InfoCard
                        icon="city"
                        title="Salles libres"
                        detail="Trouver une salle disponible maintenant"
                        onPress={() => router.push("/free-rooms")}
                    />
                </View>

                {/* Compte : réglages et déconnexion */}
                <View
                    style={[
                        styles.body,
                        styles.cards,
                        { maxWidth: getResponsiveMaxWidth() }
                    ]}
                >
                    <ActionRow
                        icon="settings"
                        label="Réglages"
                        onPress={() => router.push("/preferences")}
                    />
                    <ActionRow
                        icon="logout"
                        label="Déconnexion"
                        destructive
                        onPress={() => setLogoutVisible(true)}
                    />
                </View>
            </ScrollView>
            <ConfirmModal
                visible={logoutVisible}
                message="Êtes-vous sûr de vouloir vous déconnecter ?"
                setVisible={setLogoutVisible}
                onConfirm={() => {
                    logout();
                    router.replace("/login");
                }}
            />
        </View>
    );
}

// Information courte précédée d'une icône (ligne "métier · lien · inscription" de X)
function MetaItem({ icon, label }: { icon: AppIconName; label: string }) {
    const { colors } = useTheme();
    return (
        <View style={styles.metaItem}>
            <AppIcon name={icon} size={16} color={colors.mutedForeground} />
            <Text variant="bodySmall" tone="muted">
                {label}
            </Text>
        </View>
    );
}

// Carte cliquable : icône, titre, valeur clé et détail
function InfoCard({
    icon,
    title,
    value,
    detail,
    highlight,
    onPress
}: {
    icon: AppIconName;
    title: string;
    value?: string;
    detail: string;
    highlight?: boolean;
    onPress: () => void;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${title}${value ? ` ${value}` : ""}, ${detail}`}
            style={[
                styles.card,
                {
                    backgroundColor: colors.card,
                    borderColor: highlight ? colors.primary : colors.border
                }
            ]}
        >
            <AppIcon
                name={icon}
                size={22}
                color={highlight ? colors.primary : colors.mutedForeground}
            />
            <View style={styles.cardText}>
                <Text variant="label">{title}</Text>
                <Text variant="bodySmall" tone="muted" numberOfLines={2}>
                    {detail}
                </Text>
            </View>
            {value !== undefined && <Text variant="title">{value}</Text>}
            <ChevronRight size={18} color={colors.mutedForeground} />
        </Pressable>
    );
}

// Ligne simple de compte (réglages, déconnexion)
function ActionRow({
    icon,
    label,
    destructive,
    onPress
}: {
    icon: AppIconName;
    label: string;
    destructive?: boolean;
    onPress: () => void;
}) {
    const { colors } = useTheme();
    const color = destructive ? colors.destructive : colors.foreground;
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={styles.actionRow}
        >
            <AppIcon name={icon} size={20} color={color} />
            <Text variant="body" style={{ color }}>
                {label}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    cards: {
        marginTop: 16,
        gap: 10
    },
    card: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 14,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth
    },
    cardText: {
        flex: 1,
        gap: 2
    },
    actionRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 44
    },
    screen: {
        flex: 1
    },
    // Bouton retour rond posé sur la couverture : fond sombre translucide,
    // flèche blanche, lisible quelle que soit l'illustration (comme sur X)
    backButton: {
        position: "absolute",
        left: 12,
        width: 36,
        height: 36,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(15, 20, 25, 0.6)"
    },
    // Pleine largeur, hauteur = largeur / 4 (proportions de l'illustration)
    cover: {
        width: "100%",
        height: undefined,
        aspectRatio: COVER_RATIO,
        backgroundColor: "#FFFFFF"
    },
    body: {
        width: "100%",
        alignSelf: "center",
        paddingHorizontal: 16
    },
    // Ligne sous la couverture : avatar à gauche, switch de visibilité à droite
    avatarRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-end"
    },
    avatarRing: {
        alignSelf: "flex-start",
        marginTop: -(AVATAR_SIZE / 2 + 4),
        borderWidth: 4,
        borderRadius: radius.full
    },
    photoToggle: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8
    },
    identity: {
        marginTop: 12,
        gap: 2
    },
    meta: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 16,
        rowGap: 6,
        marginTop: 12
    },
    metaItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4
    },
    stats: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 16,
        rowGap: 4,
        marginTop: 12,
        minHeight: 32,
        alignItems: "center"
    },
    // Pousse l'icône "Mes notes" à l'extrémité droite de la ligne de chiffres
    statsIcon: {
        marginLeft: "auto"
    }
});
