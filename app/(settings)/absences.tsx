import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    View
} from "react-native";
import { useRouter } from "expo-router";
import {
    ArrowRight,
    CalendarPlus,
    CircleCheck,
    CircleX,
    Clock,
    Eye,
    EyeOff,
    Paperclip,
    X,
    type LucideIcon
} from "lucide-react-native";
import { Page, PageHeader } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";
import { updateAbsences } from "@/services/syncService";
import {
    retryJustification,
    useJustificationStore,
    type PendingJustification
} from "@/services/justification";
import { getUnavailabilityFormInfo, prefetch } from "@/services/webaurionCache";
import useAbsencesStore from "@/stores/absencesStore";
import useSessionStore from "@/stores/sessionStore";
import useSettingsStore from "@/stores/settingsStore";
import {
    ABSENCE_KIND_LABEL,
    canJustify,
    formatAbsenceDay,
    formatDuration,
    formatTimeRange,
    pendingJustificationIds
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
    const unavailabilities = useAbsencesStore(
        (state) => state.unavailabilities
    );
    const submittedIds = useAbsencesStore((state) => state.submittedIds);
    // Justification envoyée (depuis l'app ou sur WebAurion), en attente de
    // validation : toutes les absences de la période déclarée, pas seulement
    // celle depuis laquelle le formulaire a été ouvert
    const pendingIds = useMemo(
        () =>
            pendingJustificationIds({
                absences: report?.absences ?? [],
                unavailabilities,
                submittedIds
            }),
        [report, unavailabilities, submittedIds]
    );
    const justification = useJustificationStore((state) => state.pending);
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

    // Préchargement du formulaire de justification (après la relecture, dans
    // la file WebAurion) : « Justifier » s'ouvrira avec ses motifs déjà prêts
    useEffect(() => {
        if (session) prefetch(getUnavailabilityFormInfo);
    }, [session]);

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
                canJustify(absence) && !pendingIds.has(absence.id)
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

                {/* Justification envoyée en arrière-plan : avancement */}
                {justification && (
                    <JustificationBanner
                        pending={justification}
                        onEdit={() =>
                            router.push(
                                justification.absenceId
                                    ? {
                                          pathname: "/justify",
                                          params: {
                                              absence: justification.absenceId
                                          }
                                      }
                                    : "/justify"
                            )
                        }
                    />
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
                                            submitted={pendingIds.has(
                                                absence.id
                                            )}
                                            sending={
                                                justification?.status ===
                                                    "sending" &&
                                                justification.absenceId ===
                                                    absence.id
                                            }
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
                        ) : unavailabilities && unavailabilities.length > 0 ? (
                            <View className="gap-3">
                                {unavailabilities.map((item, index) => (
                                    <UnavailabilityCard
                                        key={`${item.start}-${item.end}-${index}`}
                                        unavailability={item}
                                    />
                                ))}
                            </View>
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
    sending,
    onJustify
}: {
    absence: Absence;
    submitted: boolean;
    // Justification de cette absence en cours d'envoi
    sending: boolean;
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
                {actionable && !pending && sending && (
                    <Text variant="bodySmall" tone="muted">
                        Envoi…
                    </Text>
                )}
                {actionable && !pending && !sending && (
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

type RequestStatus = {
    label: string;
    icon: LucideIcon;
    tone: "success" | "destructive" | "muted";
    iconClass: string;
};

// Statut en un mot, d'après la colonne de statut ou le motif fixé par l'ISEN
// (« En cours de validation » tant que la scolarité n'a pas traité la demande).
// null : motif sans statut reconnaissable, affiché tel quel.
function requestStatus(item: Unavailability): RequestStatus | null {
    const text = `${item.status ?? ""} ${item.reason}`.toLowerCase();
    if (/refus|rejet|non justifi/.test(text)) {
        return {
            label: "Refusée",
            icon: CircleX,
            tone: "destructive",
            iconClass: "text-destructive"
        };
    }
    if (/en cours|attente|process|pending|validation/.test(text)) {
        return {
            label: "En attente",
            icon: Clock,
            tone: "muted",
            iconClass: "text-muted-foreground"
        };
    }
    if (/valid|accept|justifi/.test(text)) {
        return {
            label: "Acceptée",
            icon: CircleCheck,
            tone: "success",
            iconClass: "text-success"
        };
    }
    return null;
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
    const status = requestStatus(unavailability);
    // Motif affiché s'il dit autre chose que le statut
    const reason =
        status &&
        /en cours de validation|in the process/i.test(unavailability.reason)
            ? ""
            : unavailability.reason;
    return (
        <View className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent">
            <View className="flex-row items-start justify-between gap-3">
                <Text variant="bodyMedium" className="flex-1">
                    {period}
                </Text>
                {status && (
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
                )}
            </View>
            {!!reason && <Text variant="bodySmall">{reason}</Text>}
            {!!unavailability.comment && (
                <Text variant="bodySmall" tone="muted" numberOfLines={3}>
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

// Avancement d'une justification envoyée en arrière-plan
function JustificationBanner({
    pending,
    onEdit
}: {
    pending: PendingJustification;
    onEdit: () => void;
}) {
    const { colors } = useTheme();
    if (pending.status === "sending") {
        return (
            <View
                className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4 dark:bg-transparent"
                accessibilityLiveRegion="polite"
            >
                <ActivityIndicator color={colors.primary} />
                <Text variant="bodyMedium" className="flex-1">
                    Envoi de la justification…
                </Text>
            </View>
        );
    }
    if (pending.status === "sent") {
        return (
            <View
                className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-4 dark:bg-transparent"
                accessibilityLiveRegion="polite"
            >
                <Icon as={CircleCheck} className="size-5 text-success" />
                <Text variant="bodyMedium" className="flex-1">
                    Justification envoyée
                </Text>
            </View>
        );
    }
    return (
        <View
            className="gap-3 rounded-xl border border-destructive bg-card p-4 dark:bg-transparent"
            accessibilityLiveRegion="assertive"
        >
            <View className="flex-row items-start gap-3">
                <Icon as={CircleX} className="size-5 text-destructive" />
                <View className="flex-1 gap-1">
                    <Text variant="bodyMedium">Échec de l&apos;envoi</Text>
                    <Text variant="bodySmall" tone="muted">
                        {pending.error}
                    </Text>
                </View>
                <Button
                    variant="ghost"
                    size="icon"
                    onPress={() => useJustificationStore.getState().dismiss()}
                    accessibilityLabel="Fermer"
                >
                    <Icon as={X} className="size-5 text-foreground" />
                </Button>
            </View>
            <View className="flex-row gap-2">
                <Button className="flex-1" onPress={retryJustification}>
                    <Text>Réessayer</Text>
                </Button>
                <Button variant="outline" className="flex-1" onPress={onEdit}>
                    <Text>Modifier</Text>
                </Button>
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
