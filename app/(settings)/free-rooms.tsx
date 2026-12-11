import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, View } from "react-native";
import { Page, PageHeader } from "@/components/Page";
import { DateTimeField } from "@/components/DateTimeField";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import useColors from "@/hooks/useColors";
import {
    getRoomOccupancySource,
    RoomSourceUnavailableError
} from "@/services/roomOccupancy";
import useSessionStore from "@/stores/sessionStore";
import {
    computeFreeRooms,
    currentSlot,
    type RoomOccupancy
} from "@/utils/freeRooms";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { ROOM_CAMPUSES, type RoomCampus } from "@/webAurion/utils/RoomUtils";

type LoadError = "unavailable" | "failed";

const dayKey = (date: Date) =>
    `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

const timeLabel = (date: Date) =>
    date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

// Salles libres : à l'instant présent ou sur la date et le créneau choisis
export default function FreeRooms() {
    const colors = useColors();
    const session = useSessionStore((state) => state.session);
    const [campus, setCampus] = useState<RoomCampus>("Nantes");
    const [slot, setSlot] = useState(() => currentSlot());
    const [occupancy, setOccupancy] = useState<{
        day: string;
        campus: RoomCampus;
        data: RoomOccupancy;
    } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<LoadError | null>(null);
    // Ignore les réponses d'une requête dépassée (changement de jour rapide)
    const requestId = useRef(0);

    const sameDay = dayKey(slot.from) === dayKey(slot.to);
    const validSlot = sameDay && slot.to > slot.from;
    const day = dayKey(slot.from);

    const load = useCallback(
        async (date: Date) => {
            const id = ++requestId.current;
            setLoading(true);
            setError(null);
            try {
                const data = await getRoomOccupancySource(
                    session
                ).fetchOccupancy(date, campus);
                if (id !== requestId.current) return;
                setOccupancy({ day: dayKey(date), campus, data });
            } catch (e) {
                if (id !== requestId.current) return;
                setOccupancy(null);
                setError(
                    e instanceof RoomSourceUnavailableError
                        ? "unavailable"
                        : "failed"
                );
            } finally {
                if (id === requestId.current) setLoading(false);
            }
        },
        [session, campus]
    );

    // Les données sont celles d'une journée : on ne recharge que si le jour change
    useEffect(() => {
        void load(slot.from);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [day, load]);

    const rooms = useMemo(
        () =>
            occupancy &&
            occupancy.day === day &&
            occupancy.campus === campus &&
            validSlot
                ? computeFreeRooms(occupancy.data, slot.from, slot.to)
                : [],
        [occupancy, day, campus, validSlot, slot]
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
                    refreshing={false}
                    onRefresh={() => void load(slot.from)}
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

                <View className="flex-row flex-wrap gap-2">
                    {ROOM_CAMPUSES.map((name) => (
                        <Button
                            key={name}
                            size="sm"
                            variant={name === campus ? "default" : "outline"}
                            onPress={() => setCampus(name)}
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
                        L'occupation des salles n'est pas encore disponible pour
                        votre compte.
                    </Text>
                ) : error ? (
                    <View className="items-start gap-3">
                        <Text tone="destructive">
                            Impossible de récupérer les salles. Vérifiez votre
                            connexion puis réessayez.
                        </Text>
                        <Button
                            variant="outline"
                            onPress={() => void load(slot.from)}
                        >
                            <Text>Réessayer</Text>
                        </Button>
                    </View>
                ) : rooms.length === 0 ? (
                    <Text tone="muted">
                        Aucune salle libre de {timeLabel(slot.from)} à{" "}
                        {timeLabel(slot.to)}.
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
                                className="rounded-xl border border-border bg-card p-4"
                            >
                                <Text variant="label">{room}</Text>
                                <Text tone="muted">
                                    {freeUntil
                                        ? `Libre jusqu'à ${timeLabel(freeUntil)}`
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
