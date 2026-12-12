import { useEffect, useMemo, useState } from "react";
import { RefreshControl, View } from "react-native";
import { Page, PageHeader } from "@/components/Page";
import { DateTimeField } from "@/components/DateTimeField";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import {
    getRoomOccupancySource,
    RoomSourceUnavailableError
} from "@/services/roomOccupancy";
import { useTheme } from "@/providers/ThemeProvider";
import useSessionStore from "@/stores/sessionStore";
import {
    computeFreeRooms,
    currentSlot,
    type RoomOccupancy
} from "@/utils/freeRooms";
import { formatTime } from "@/utils/date";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { ROOM_CAMPUSES, type RoomCampus } from "@/webAurion/utils/RoomUtils";

type LoadError = "unavailable" | "failed";

const dayKey = (date: Date) =>
    `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

// Salles libres : à l'instant présent ou sur la date et le créneau choisis
export default function FreeRooms() {
    const { colors } = useTheme();
    const session = useSessionStore((state) => state.session);
    const [campus, setCampus] = useState<RoomCampus>("Nantes");
    const [slot, setSlot] = useState(() => currentSlot());
    // Nouvelle lecture demandée (réessayer, tirer pour rafraîchir)
    const [reloads, setReloads] = useState(0);
    // Résultat de la dernière lecture, identifié par ce qu'il concerne
    const [result, setResult] = useState<{
        key: string;
        data?: RoomOccupancy;
        error?: LoadError;
    } | null>(null);

    const sameDay = dayKey(slot.from) === dayKey(slot.to);
    const validSlot = sameDay && slot.to > slot.from;
    const day = dayKey(slot.from);
    // Les données sont celles d'une journée d'un campus : on ne recharge que si l'un des deux change
    const key = `${campus}|${day}|${reloads}`;
    const loading = result?.key !== key;
    const error = !loading ? result?.error : undefined;

    useEffect(() => {
        let cancelled = false;
        getRoomOccupancySource(session)
            .fetchOccupancy(slot.from, campus)
            .then((data) => !cancelled && setResult({ key, data }))
            .catch((e) => {
                if (cancelled) return;
                setResult({
                    key,
                    error:
                        e instanceof RoomSourceUnavailableError
                            ? "unavailable"
                            : "failed"
                });
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, session]);

    const reload = () => setReloads((count) => count + 1);

    const rooms = useMemo(
        () =>
            result?.key === key && result.data && validSlot
                ? computeFreeRooms(result.data, slot.from, slot.to)
                : [],
        [result, key, validSlot, slot]
    );

    const setFrom = (from: Date) =>
        setSlot((current) => {
            // Garde la durée du créneau quand le début avance
            const length = Math.max(
                current.to.getTime() - current.from.getTime(),
                60 * 60 * 1000
            );
            return {
                from,
                to:
                    from >= current.to || dayKey(from) !== dayKey(current.to)
                        ? new Date(from.getTime() + length)
                        : current.to
            };
        });

    return (
        <Page
            scrollable
            refreshControl={
                <RefreshControl
                    refreshing={loading && !!result?.data}
                    onRefresh={reload}
                    colors={[colors.primary]}
                    tintColor={colors.primary}
                />
            }
        >
            <View
                className="w-full gap-6 self-center"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader title="Salles libres" returnTo="Profil" />

                <View
                    className="flex-row flex-wrap gap-2"
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Campus"
                >
                    {ROOM_CAMPUSES.map((name) => (
                        <Button
                            key={name}
                            size="sm"
                            variant={name === campus ? "default" : "outline"}
                            onPress={() => setCampus(name)}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: name === campus }}
                        >
                            <Text>{name}</Text>
                        </Button>
                    ))}
                </View>

                <View className="gap-1">
                    <DateTimeField
                        label="De"
                        value={slot.from}
                        onChange={setFrom}
                    />
                    <DateTimeField
                        label="À"
                        value={slot.to}
                        onChange={(to) => setSlot((c) => ({ ...c, to }))}
                    />
                    <Button
                        variant="outline"
                        onPress={() => setSlot(currentSlot())}
                        accessibilityLabel="Revenir à maintenant"
                    >
                        <Text>Maintenant</Text>
                    </Button>
                </View>

                {!validSlot ? (
                    <Text tone="destructive">
                        {sameDay
                            ? "L'heure de fin doit suivre l'heure de début."
                            : "Choisissez un créneau sur une seule journée."}
                    </Text>
                ) : loading ? (
                    <View className="gap-3">
                        <Skeleton className="h-16 w-full rounded-xl" />
                        <Skeleton className="h-16 w-full rounded-xl" />
                        <Skeleton className="h-16 w-full rounded-xl" />
                    </View>
                ) : error === "unavailable" ? (
                    <Text tone="muted">
                        Connectez-vous à WebAurion pour consulter les salles
                        libres.
                    </Text>
                ) : error ? (
                    <View className="items-start gap-3">
                        <Text tone="destructive">
                            Impossible de récupérer les salles. Vérifiez votre
                            connexion puis réessayez.
                        </Text>
                        <Button variant="outline" onPress={reload}>
                            <Text>Réessayer</Text>
                        </Button>
                    </View>
                ) : rooms.length === 0 ? (
                    <Text tone="muted">
                        Aucune salle libre de {formatTime(slot.from)} à{" "}
                        {formatTime(slot.to)}.
                    </Text>
                ) : (
                    <View className="gap-3">
                        <Text tone="muted">
                            {rooms.length} salle{rooms.length > 1 ? "s" : ""}{" "}
                            libre{rooms.length > 1 ? "s" : ""}
                        </Text>
                        {rooms.map(({ room, freeUntil }) => (
                            <View
                                key={room}
                                className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent"
                            >
                                <Text variant="label">{room}</Text>
                                <Text tone="muted">
                                    {freeUntil
                                        ? `Libre jusqu'à ${formatTime(freeUntil)}`
                                        : "Libre le reste de la journée"}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        </Page>
    );
}
