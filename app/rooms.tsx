import { useCallback, useRef, useState } from "react";
import {
    ActivityIndicator,
    AppState,
    RefreshControl,
    StyleSheet,
    TextInput,
    View
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { Page } from "@/components/Page";
import { Text } from "@/components/Texts";
import { AnimatedPressable } from "@/components/Buttons";
import useColors from "@/hooks/useColors";
import useSessionStore from "@/stores/sessionStore";
import { PlanningEvent } from "@/webAurion/utils/types";
import { getRoomAvailability } from "@/utils/rooms";
import { useWebSession } from "@/hooks/useWebSession";
import { getResponsiveMaxWidth } from "@/utils/responsive";

const time = (date: Date) =>
    date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const dateTime = (date: Date) =>
    `${date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${time(date)}`;

export default function RoomsScreen() {
    useWebSession();
    const colors = useColors();
    const router = useRouter();
    const session = useSessionStore((state) => state.session);
    const [events, setEvents] = useState<PlanningEvent[]>([]);
    const [now, setNow] = useState(new Date());
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const busy = useRef(false);
    const generation = useRef(0);

    const refresh = useCallback(async () => {
        if (busy.current) return;
        const request = generation.current;
        busy.current = true;
        setLoading(true);
        try {
            if (!session) throw new Error("session");
            const result = await session.getPlanningApi().fetchPlanning(0);
            if (generation.current !== request) return;
            setEvents(result);
            setUpdatedAt(new Date());
            setNow(new Date());
            setError(null);
        } catch {
            if (generation.current === request)
                setError(
                    "Actualisation impossible. Vérifie ta connexion et ta session, puis réessaie."
                );
        } finally {
            if (generation.current === request) {
                busy.current = false;
                setLoading(false);
            }
        }
    }, [session]);

    useFocusEffect(
        useCallback(() => {
            generation.current += 1;
            busy.current = false;
            setEvents([]);
            setUpdatedAt(null);
            void refresh();
            const timer = setInterval(() => {
                if (AppState.currentState === "active") {
                    setNow(new Date());
                    void refresh();
                }
            }, 60000);
            const subscription = AppState.addEventListener(
                "change",
                (state) => {
                    if (state === "active") {
                        setNow(new Date());
                        void refresh();
                    }
                }
            );
            return () => {
                generation.current += 1;
                clearInterval(timer);
                subscription.remove();
            };
        }, [refresh])
    );

    const rooms = getRoomAvailability(events, now).filter((room) =>
        room.name
            .toLocaleLowerCase("fr")
            .includes(search.trim().toLocaleLowerCase("fr"))
    );
    const stale =
        error !== null ||
        (updatedAt !== null && now.getTime() - updatedAt.getTime() > 120000);
    return (
        <Page
            scrollable
            refreshControl={
                <RefreshControl
                    refreshing={loading}
                    onRefresh={() => void refresh()}
                    tintColor={colors.primary}
                />
            }
            style={styles.page}
        >
            <View style={styles.header}>
                <AnimatedPressable
                    accessibilityRole="button"
                    accessibilityLabel="Retour aux cours"
                    onPress={() =>
                        router.canGoBack()
                            ? router.back()
                            : router.replace("/(tabs)/planning")
                    }
                    style={styles.touch}
                >
                    <MaterialIcons
                        name="arrow-back"
                        size={26}
                        color={colors.black}
                    />
                </AnimatedPressable>
                <Text style={styles.title}>Salles</Text>
                <AnimatedPressable
                    accessibilityRole="button"
                    accessibilityLabel="Actualiser les salles"
                    disabled={loading}
                    onPress={() => void refresh()}
                    style={styles.touch}
                >
                    <MaterialIcons
                        name="refresh"
                        size={26}
                        color={colors.primary}
                    />
                </AnimatedPressable>
            </View>
            <View
                style={[
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border }
                ]}
            >
                <Text style={styles.heading}>
                    Disponibilité selon le planning
                </Text>
                <Text>
                    Seul ton planning personnel est accessible. Les cours des
                    autres promotions ne sont pas inclus : une salle sans cours
                    affiché n’est pas forcément libre.
                </Text>
                <Text>
                    {session?.isDemo()
                        ? "Mode démo · données fictives"
                        : "Source : ton planning WebAurion de la semaine"}
                </Text>
                {updatedAt && (
                    <Text>
                        {stale ? "Données anciennes · " : ""}Actualisé à{" "}
                        {time(updatedAt)} · mise à jour chaque minute
                    </Text>
                )}
            </View>
            <TextInput
                accessibilityLabel="Rechercher une salle"
                placeholder="Rechercher une salle…"
                placeholderTextColor={colors.gray}
                value={search}
                onChangeText={setSearch}
                style={[
                    styles.search,
                    {
                        color: colors.black,
                        backgroundColor: colors.card,
                        borderColor: colors.border
                    }
                ]}
            />
            {loading && !updatedAt && (
                <ActivityIndicator
                    color={colors.primary}
                    accessibilityLabel="Chargement des salles"
                />
            )}
            {error && <Text accessibilityRole="alert">{error}</Text>}
            {!loading && updatedAt && rooms.length === 0 && (
                <Text>
                    {search
                        ? "Aucune salle ne correspond à ta recherche."
                        : "Aucune salle renseignée dans ton planning de cette semaine."}
                </Text>
            )}
            {rooms.map((room) => (
                <View
                    key={room.name}
                    style={[
                        styles.card,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border
                        }
                    ]}
                >
                    <Text style={styles.heading}>{room.name}</Text>
                    <Text style={{ color: colors.primary, fontWeight: "600" }}>
                        {stale
                            ? "Occupation à revérifier"
                            : room.occupiedUntil
                              ? `Cours prévu jusqu’à ${time(room.occupiedUntil)}`
                              : "Disponibilité non vérifiée"}
                    </Text>
                    {room.nextCourse && (
                        <Text>
                            Prochain cours connu : {dateTime(room.nextCourse)}
                        </Text>
                    )}
                    {!room.occupiedUntil && (
                        <Text>Aucun cours de ton planning en ce moment.</Text>
                    )}
                </View>
            ))}
        </Page>
    );
}

const styles = StyleSheet.create({
    page: {
        gap: 16,
        width: "100%",
        maxWidth: getResponsiveMaxWidth(),
        alignSelf: "center",
        paddingBottom: 40
    },
    header: { flexDirection: "row", alignItems: "center", gap: 12 },
    touch: {
        minWidth: 48,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center"
    },
    title: { flex: 1, fontSize: 24, fontWeight: "700" },
    heading: { fontSize: 17, fontWeight: "600" },
    card: { padding: 16, borderRadius: 14, borderWidth: 1, gap: 8 },
    search: {
        minHeight: 48,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderRadius: 12,
        fontSize: 16
    }
});
