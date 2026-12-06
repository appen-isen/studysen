import { useCallback, useState } from "react";
import { Pressable, RefreshControl, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
    ChevronRight,
    CircleCheck,
    Clock,
    Paperclip,
    ThumbsUp,
    type LucideIcon
} from "lucide-react-native";
import { AppIcon } from "@/components/icons";
import { Page, PageHeader } from "@/components/Page";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";
import useCacheStore from "@/stores/cacheStore";
import useSessionStore from "@/stores/sessionStore";
import {
    getInternationalFormInfo,
    getInternationalPeriods,
    prefetch
} from "@/services/webaurionCache";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { getUserErrorMessage } from "@/webAurion/api/errors";
import type { InternationalPeriod } from "@/webAurion/utils/InternationalUtils";

// Mes expériences internationales (WebAurion) : déclarer un départ, suivre ses périodes
export default function International() {
    const router = useRouter();
    const { colors } = useTheme();
    const session = useSessionStore((state) => state.session);
    // Dernière liste connue, affichée tout de suite ; mise à jour en fond
    const periods = useCacheStore(
        (state) => state.entries.internationalPeriods?.data ?? null
    );
    // Relecture en fond (liste visible) / tirer pour rafraîchir
    const [updating, setUpdating] = useState(false);
    const [pulling, setPulling] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(
        async ({ force = false } = {}) => {
            if (!session) return;
            setUpdating(true);
            try {
                await getInternationalPeriods({ force });
                setError("");
            } catch (cause) {
                console.warn("International periods unavailable:", cause);
                setError(
                    getUserErrorMessage(
                        cause,
                        "Vos périodes n'ont pas pu être mises à jour. Tirez pour réessayer."
                    )
                );
            } finally {
                setUpdating(false);
                setPulling(false);
            }
        },
        [session]
    );

    // Relecture à chaque retour sur la page, et préchargement du formulaire
    // « Nouvelle période » pour qu'il s'ouvre sans attente
    useFocusEffect(
        useCallback(() => {
            void load();
            prefetch(getInternationalFormInfo);
        }, [load])
    );

    return (
        <Page
            scrollable
            refreshControl={
                <RefreshControl
                    refreshing={pulling}
                    onRefresh={() => {
                        setPulling(true);
                        void load({ force: true });
                    }}
                    colors={[colors.primary]}
                    tintColor={colors.primary}
                />
            }
        >
            <View
                className="w-full gap-6 self-center"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader title="Moi à l'international" returnTo="Accueil" />

                {!session && (
                    <Text tone="muted">
                        Hors ligne : connectez-vous à WebAurion pour voir vos
                        périodes.
                    </Text>
                )}

                <View className="gap-3">
                    <Text variant="subtitle">
                        Partir à l&apos;international
                    </Text>
                    <Pressable
                        onPress={() => router.push("/international-new")}
                        disabled={!session}
                        accessibilityRole="button"
                        accessibilityLabel="Déclarer une période à l'international"
                        accessibilityState={{ disabled: !session }}
                        className={`min-h-16 flex-row items-center gap-4 rounded-xl border border-border bg-card p-4 active:opacity-70 dark:bg-transparent ${
                            session ? "" : "opacity-50"
                        }`}
                    >
                        <View className="size-10 items-center justify-center rounded-full bg-accent">
                            <AppIcon name="international" size={20} />
                        </View>
                        <View className="flex-1 gap-0.5">
                            <Text variant="bodyMedium">Nouvelle période</Text>
                            <Text variant="bodySmall" tone="muted">
                                Stage, semestre, césure…
                            </Text>
                        </View>
                        <Icon
                            as={ChevronRight}
                            className="size-5 text-muted-foreground"
                        />
                    </Pressable>
                </View>

                <View className="gap-3">
                    <View className="flex-row items-center justify-between gap-3">
                        <Text variant="subtitle">Mes périodes réalisées</Text>
                        {/* Mise à jour discrète : la liste reste affichée */}
                        {updating && !pulling && periods !== null && (
                            <Text variant="caption" tone="muted">
                                Mise à jour…
                            </Text>
                        )}
                    </View>
                    {!!error && <Text tone="destructive">{error}</Text>}
                    {periods === null ? (
                        updating ? (
                            <ListSkeleton />
                        ) : null
                    ) : periods.length === 0 ? (
                        <Text tone="muted">Aucune période déclarée.</Text>
                    ) : (
                        periods.map((period) => (
                            <PeriodRow key={period.id} period={period} />
                        ))
                    )}
                </View>
            </View>
        </Page>
    );
}

type Status = {
    label: string;
    icon: LucideIcon;
    tone: "success" | "info" | "muted";
    iconClass: string;
};

// Statut en un mot : validée par l'ISEN, acceptée par le responsable, ou en attente
function periodStatus(period: InternationalPeriod): Status {
    if (period.validated === "yes") {
        return {
            label: "Validée",
            icon: CircleCheck,
            tone: "success",
            iconClass: "text-success"
        };
    }
    if (period.accepted === "yes") {
        return {
            label: "Acceptée",
            icon: ThumbsUp,
            tone: "info",
            iconClass: "text-info"
        };
    }
    return {
        label: "En attente",
        icon: Clock,
        tone: "muted",
        iconClass: "text-muted-foreground"
    };
}

function PeriodRow({ period }: { period: InternationalPeriod }) {
    const status = periodStatus(period);
    const weeks = period.weeks ? `${period.weeks} sem.` : "";
    return (
        <View className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent">
            <View className="flex-row items-center justify-between gap-3">
                <Text variant="bodyMedium" className="flex-1" numberOfLines={1}>
                    {period.country || "Pays non précisé"}
                </Text>
                <View
                    className="flex-row items-center gap-1"
                    accessibilityLabel={`Statut : ${status.label}`}
                >
                    <Icon
                        as={status.icon}
                        className={`size-4 ${status.iconClass}`}
                    />
                    <Text variant="label" tone={status.tone}>
                        {status.label}
                    </Text>
                </View>
            </View>
            <Text variant="bodySmall" numberOfLines={1}>
                {[period.frame, weeks].filter(Boolean).join(" · ")}
            </Text>
            {!!period.period && (
                <Text variant="bodySmall" tone="muted">
                    {period.period}
                </Text>
            )}
            {!!period.documents && (
                <View className="mt-1 flex-row items-center gap-1.5">
                    <Icon
                        as={Paperclip}
                        className="size-4 text-muted-foreground"
                    />
                    <Text variant="bodySmall" tone="muted" numberOfLines={1}>
                        {period.documents}
                    </Text>
                </View>
            )}
        </View>
    );
}

function ListSkeleton() {
    return (
        <View className="gap-3">
            {[0, 1].map((key) => (
                <Skeleton key={key} className="h-24 w-full rounded-xl" />
            ))}
        </View>
    );
}
