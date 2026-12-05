import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, View } from "react-native";
import { useRouter } from "expo-router";
import {
    ArrowRight,
    CalendarPlus,
    Eye,
    EyeOff,
    Paperclip
} from "lucide-react-native";
import { Page, PageHeader } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";
import { updateAbsences } from "@/services/syncService";
import useAbsencesStore from "@/stores/absencesStore";
import useSessionStore from "@/stores/sessionStore";
import useSettingsStore from "@/stores/settingsStore";
import {
    ABSENCE_KIND_LABEL,
    canJustify,
    formatAbsenceDay,
    formatDuration,
    formatTimeRange
} from "@/utils/absences";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import type { Absence, Unavailability } from "@/webAurion/utils/AbsenceUtils";

type Tab = "absences" | "unavailability";

// En dessous de ce délai, les absences gardées en mémoire sont à jour
const RECENT_MS = 60 * 1000;

// Absences relevées par l'ISEN et indisponibilités déclarées (WebAurion, Scolarité)
export default function Absences() {
    const router = useRouter();
    const { colors } = useTheme();
    const session = useSessionStore((state) => state.session);
    const report = useAbsencesStore((state) => state.report);
    const unavailability = useAbsencesStore((state) => state.unavailability);
    const submittedIds = useAbsencesStore((state) => state.submittedIds);
    const hidden = useSettingsStore((state) => state.settings.hideAbsences);
    const setSettings = useSettingsStore((state) => state.setSettings);
    const [tab, setTab] = useState<Tab>("absences");
    // Relecture à l'ouverture, sauf si les absences ont été lues il y a moins
    // d'une minute (aller-retour rapide entre pages) ; tirer force la relecture
    const [needsReload] = useState(() => {
        const { lastFetched } = useAbsencesStore.getState();
        return !lastFetched || Date.now() - lastFetched > RECENT_MS;
    });
    const [refreshing, setRefreshing] = useState(!!session && needsReload);
    const [failed, setFailed] = useState(false);

    const reload = useCallback(async () => {
        try {
            setFailed(!(await updateAbsences(true)));
        } finally {
            setRefreshing(false);
        }
    }, []);

    // Relecture à l'ouverture : la page doit refléter WebAurion
    useEffect(() => {
        if (session && needsReload) void reload();
    }, [session, needsReload, reload]);

    const refresh = () => {
        if (!session) return;
        setRefreshing(true);
        void reload();
    };

    const justify = (absence?: Absence) =>
        router.push(
            absence
                ? { pathname: "/justify", params: { absence: absence.id } }
                : "/justify"
        );

    const toJustify =
        report?.absences.filter(
            (absence) =>
                canJustify(absence) && !submittedIds.includes(absence.id)
        ).length ?? 0;
    const loading = refreshing && !report;

    return (
        <Page
            scrollable
            refreshControl={
                <RefreshControl
                    refreshing={refreshing && !!report}
                    onRefresh={refresh}
                    colors={[colors.primary]}
                    tintColor={colors.primary}
                />
            }
        >
            <View
                className="w-full gap-6 self-center"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader title="Indisponibilités" returnTo="Profil">
                    <Button
                        variant="ghost"
                        size="icon"
                        onPress={() => setSettings("hideAbsences", !hidden)}
                        accessibilityLabel={
                            hidden
                                ? "Afficher les absences"
                                : "Masquer les absences"
                        }
                    >
                        <Icon
                            as={hidden ? Eye : EyeOff}
                            className="size-5 text-foreground"
                        />
                    </Button>
                </PageHeader>

                {!session && (
                    <Text tone="muted">
                        Hors ligne : connectez-vous à WebAurion pour mettre à
                        jour ces informations.
                    </Text>
                )}
                {failed && (
                    <Text tone="destructive">
                        WebAurion ne répond pas. Tirez pour réessayer.
                    </Text>
                )}

                <Tabs
                    value={tab}
                    onValueChange={(value) => setTab(value as Tab)}
                >
                    <TabsList className="w-full">
                        <TabsTrigger value="absences" className="flex-1">
                            <Text>Absences</Text>
                        </TabsTrigger>
                        <TabsTrigger value="unavailability" className="flex-1">
                            <Text>Indisponibilités</Text>
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="absences" className="gap-4 pt-4">
                        {hidden ? (
                            <HiddenNotice
                                onShow={() =>
                                    setSettings("hideAbsences", false)
                                }
                            />
                        ) : loading ? (
                            <ListSkeleton />
                        ) : !report || report.absences.length === 0 ? (
                            <Text tone="muted">
                                Aucune absence enregistrée.
                            </Text>
                        ) : (
                            <>
                                <Text tone="muted">
                                    {summary(
                                        report.total,
                                        report.totalDuration,
                                        toJustify
                                    )}
                                </Text>
                                <View className="gap-3">
                                    {report.absences.map((absence) => (
                                        <AbsenceRow
                                            key={absence.id}
                                            absence={absence}
                                            submitted={submittedIds.includes(
                                                absence.id
                                            )}
                                            onJustify={() => justify(absence)}
                                        />
                                    ))}
                                </View>
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="unavailability" className="gap-4 pt-4">
                        <Button
                            size="lg"
                            onPress={() => justify()}
                            disabled={!session}
                            accessibilityLabel="Déclarer une indisponibilité"
                        >
                            <Icon
                                as={CalendarPlus}
                                className="size-5 text-primary-foreground"
                            />
                            <Text>Déclarer</Text>
                        </Button>
                        {loading ? (
                            <ListSkeleton />
                        ) : unavailability ? (
                            <UnavailabilityCard
                                unavailability={unavailability}
                            />
                        ) : (
                            <Text tone="muted">
                                Aucune indisponibilité déclarée.
                            </Text>
                        )}
                    </TabsContent>
                </Tabs>
            </View>
        </Page>
    );
}

// "4 absences · 10 h 30 · 1 à justifier"
function summary(total: number, duration: string, toJustify: number): string {
    return [
        `${total} absence${total > 1 ? "s" : ""}`,
        duration && formatDuration(duration),
        toJustify > 0 && `${toJustify} à justifier`
    ]
        .filter(Boolean)
        .join(" · ");
}

// Couleur du statut : à justifier en rouge, retard en orange, justifiée en vert
const KIND_TONE: Record<
    Absence["kind"],
    "destructive" | "warning" | "success" | "muted"
> = {
    unjustified: "destructive",
    late: "warning",
    justified: "success",
    other: "muted"
};

function AbsenceRow({
    absence,
    submitted,
    onJustify
}: {
    absence: Absence;
    submitted: boolean;
    onJustify: () => void;
}) {
    const what = absence.course || absence.discipline || absence.reason;
    const time = formatTimeRange(absence);
    const actionable = canJustify(absence);
    // Envoyée depuis l'app, en attente de validation par l'ISEN
    const pending = actionable && submitted;
    return (
        <View className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent">
            <View className="flex-row items-center justify-between gap-3">
                <Text variant="label" className="capitalize">
                    {formatAbsenceDay(absence)}
                </Text>
                {/* Statut : texte coloré selon l'état */}
                <Text variant="label" tone={KIND_TONE[absence.kind]}>
                    {ABSENCE_KIND_LABEL[absence.kind]}
                </Text>
            </View>
            <Text variant="bodyMedium" numberOfLines={2}>
                {what}
            </Text>
            <View className="flex-row items-center justify-between gap-3">
                <Text variant="bodySmall" tone="muted" className="flex-1">
                    {[time, formatDuration(absence.duration)]
                        .filter(Boolean)
                        .join(" · ")}
                </Text>
                {pending && (
                    <Text variant="bodySmall" tone="success">
                        Justification envoyée
                    </Text>
                )}
                {actionable && !pending && (
                    <Pressable
                        onPress={onJustify}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={`Justifier l'absence du ${formatAbsenceDay(absence)}`}
                        className="flex-row items-center gap-1 active:opacity-60"
                    >
                        <Text variant="label">Justifier</Text>
                        <Icon
                            as={ArrowRight}
                            className="size-4 text-foreground"
                        />
                    </Pressable>
                )}
            </View>
        </View>
    );
}

function UnavailabilityCard({
    unavailability
}: {
    unavailability: Unavailability;
}) {
    const period =
        unavailability.end && unavailability.end !== unavailability.start
            ? `${unavailability.start} → ${unavailability.end}`
            : unavailability.start;
    return (
        <View className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent">
            <Text variant="caption" tone="muted">
                Dernière déclaration
            </Text>
            <Text variant="bodyMedium">{period}</Text>
            {!!unavailability.reason && (
                <Text variant="bodySmall">{unavailability.reason}</Text>
            )}
            {!!unavailability.comment && (
                <Text variant="bodySmall" tone="muted">
                    {unavailability.comment}
                </Text>
            )}
            <View className="mt-1 flex-row items-center gap-1.5">
                <Icon as={Paperclip} className="size-4 text-muted-foreground" />
                <Text variant="bodySmall" tone="muted">
                    {unavailability.proof
                        ? "Justificatif envoyé"
                        : "Sans justificatif"}
                </Text>
            </View>
        </View>
    );
}

function HiddenNotice({ onShow }: { onShow: () => void }) {
    return (
        <View className="items-center gap-3 rounded-xl border border-border bg-card p-6 dark:bg-transparent">
            <Icon as={EyeOff} className="size-6 text-muted-foreground" />
            <Text variant="bodyMedium">Absences masquées</Text>
            <Button variant="outline" onPress={onShow}>
                <Text>Afficher</Text>
            </Button>
        </View>
    );
}

function ListSkeleton() {
    return (
        <View className="gap-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
        </View>
    );
}
