import { useEffect, useRef, useState } from "react";
import { View, RefreshControl } from "react-native";
import {
    CalendarCheck,
    ChevronRight,
    type LucideIcon
} from "lucide-react-native";
import { APP_ICONS } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import useColors from "@/hooks/useColors";
import useSessionStore from "@/stores/sessionStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";
import { syncData, updatePlanning } from "@/services/syncService";
import { Note, PlanningEvent } from "@/webAurion/utils/types";
import {
    findEvent,
    getCurrentEvent,
    getNextDayEvents,
    getNextEventToday,
    updatePlanningForListMode
} from "@/utils/planning";
import { getRelativeDayLabel } from "@/utils/date";
import { ListEvent } from "@/components/planning/PlanningList";
import EventModal from "@/components/modals/EventModal";
import { getLatestNotes } from "@/utils/notes";
import { useRouter } from "expo-router";
import {
    registerDeviceForNotifications,
    requestPermissions
} from "@/utils/notificationConfig";
import useSettingsStore, { campusToId } from "@/stores/settingsStore";
import { Page } from "@/components/Page";
import { NoteElement } from "@/components/Note";
import NoteModal from "@/components/modals/NoteModal";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { ProfileMenuButton } from "@/components/ProfileMenu";
import { BrandLogo } from "@/components/BrandLogo";

export default function HomeScreen() {
    const router = useRouter();
    const { notes } = useNotesStore();
    const colors = useColors();
    // Gestion du planning
    const { planning } = usePlanningStore();
    const session = useSessionStore((state) => state.session);
    // On formate le planning pour le mode liste
    const formattedPlanning = updatePlanningForListMode(planning);

    //Permet de stocker l'événement sélectionné pour l'afficher dans la modal
    const [selectedEvent, setSelectedEvent] = useState<PlanningEvent | null>();
    const [eventModalInfoVisible, setEventModalInfoVisible] = useState(false);
    //Permet de stocker la note sélectionnée pour l'afficher dans la modal
    const [selectedNote, setSelectedNote] = useState<Note | null>();
    const [noteModalInfoVisible, setNoteModalInfoVisible] = useState(false);

    // Si le planning chargé ne contient plus rien après aujourd'hui (week-end,
    // fin de semaine), la semaine suivante n'a jamais été téléchargée :
    // on la précharge pour alimenter la section « À venir ».
    // Une seule tentative par session : si cette semaine est vide aussi (vacances,
    // compte démo), relancer à chaque mise à jour du planning bouclait à l'infini.
    const prefetchedForSession = useRef<unknown>(null);
    useEffect(() => {
        // Pas de requête avant la fin de la connexion automatique
        if (!session || prefetchedForSession.current === session) return;
        const hasFutureEvents = planning.some(
            (event) => new Date(event.end) > new Date()
        );
        if (hasFutureEvents) return;
        prefetchedForSession.current = session;
        void updatePlanning(1);
    }, [planning, session]);

    // Demande initiale si au moins un type de notification est activé.
    useEffect(() => {
        const { settings } = useSettingsStore.getState();
        if (!settings.notificationsEnabled && !settings.clubsNotifications) {
            return;
        }
        requestPermissions().then((granted) => {
            const { settings: currentSettings } = useSettingsStore.getState();
            if (granted && currentSettings.clubsNotifications) {
                registerDeviceForNotifications(
                    campusToId(currentSettings.campus)
                );
            }
        });
    }, []);

    // Action lors de l'appui sur le bouton pour afficher les notes
    const handleViewNotes = () => {
        router.push("/notes");
    };

    // Un seul calcul par rendu, partagé par les lignes et l'état vide
    const currentEvent = getCurrentEvent(formattedPlanning);
    const nextEvent = getNextEventToday(formattedPlanning);
    // Journée terminée (ou vide) : on bascule sur le prochain jour avec des cours
    const nextDay =
        currentEvent === null && nextEvent === null
            ? getNextDayEvents(formattedPlanning)
            : null;

    //Affiche les informations d'un cours dans une modal
    const openEvent = (planningEvent: PlanningEvent) => {
        //Si c'est un congé, on affiche directement les informations
        if (planningEvent.className === "CONGES") {
            setSelectedEvent(planningEvent);
        } else {
            //Sinon on affiche les informations complètes de l'événement
            setSelectedEvent(findEvent(planning, planningEvent));
        }
        setEventModalInfoVisible(true);
    };

    return (
        <Page
            scrollable={true}
            refreshControl={
                <RefreshControl
                    refreshing={false}
                    onRefresh={syncData}
                    colors={[colors.primary]} // Android
                    tintColor={colors.primary} // iOS
                />
            }
        >
            <View
                className="w-full gap-8 self-center pb-8 pt-6"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                {/* En-tête : avatar (ouvre le panneau latéral) et logo Studysen centré */}
                <View className="h-11 flex-row items-center justify-center">
                    <View className="absolute left-0">
                        {/* Pas de bonnet ici : le logo de l'accueil en porte déjà un */}
                        <ProfileMenuButton hat={false} />
                    </View>
                    <BrandLogo
                        variant="wordmark"
                        height={26}
                        label="Studysen, accueil"
                    />
                </View>

                {/* Événement en cours et suivant (ou journée à venir si la journée est finie) */}
                <Section title={nextDay ? "À venir" : "En ce moment"}>
                    {currentEvent !== null && (
                        <ListEvent
                            event={currentEvent}
                            handleLayout={() => {}}
                            onPress={openEvent}
                        />
                    )}
                    {nextEvent !== null && (
                        <ListEvent
                            event={nextEvent}
                            handleLayout={() => {}}
                            onPress={openEvent}
                        />
                    )}
                    {/* Tous les cours du jour sont finis : la journée à venir */}
                    {nextDay !== null && (
                        <View className="gap-3">
                            <Text variant="body" tone="muted">
                                {getRelativeDayLabel(nextDay.date)}
                            </Text>
                            {nextDay.events.map((event) => (
                                <ListEvent
                                    key={`${event.id}-${event.start}`}
                                    event={event}
                                    handleLayout={() => {}}
                                    onPress={openEvent}
                                />
                            ))}
                        </View>
                    )}
                    {/* Si aucun événement n'est trouvé, on affiche un message */}
                    {currentEvent === null &&
                        nextEvent === null &&
                        nextDay === null && (
                            <EmptyRow icon={CalendarCheck}>
                                Aucun cours à venir
                            </EmptyRow>
                        )}
                </Section>

                {/* Notes */}
                <Section
                    title="Notes récentes"
                    action={
                        notes.length > 0 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onPress={handleViewNotes}
                                hitSlop={8}
                                accessibilityLabel="Voir toutes les notes"
                            >
                                <Text>Voir tout</Text>
                                <Icon as={ChevronRight} className="size-4" />
                            </Button>
                        )
                    }
                >
                    {notes.length > 0 ? (
                        // Les trois dernières notes
                        <View className="rounded-2xl border border-border px-4 py-2">
                            {getLatestNotes(notes, 3).map((note, index) => (
                                <NoteElement
                                    key={note.code + index}
                                    note={note}
                                    onPress={() => {
                                        setSelectedNote(note);
                                        setNoteModalInfoVisible(true);
                                    }}
                                />
                            ))}
                        </View>
                    ) : (
                        <EmptyRow icon={APP_ICONS.school}>
                            Aucune note pour le moment
                        </EmptyRow>
                    )}
                </Section>
            </View>
            {/* Modal pour afficher les informations d'un cours */}
            {selectedEvent && (
                <EventModal
                    event={selectedEvent}
                    visible={eventModalInfoVisible}
                    setVisible={setEventModalInfoVisible}
                ></EventModal>
            )}
            {/* Modal pour afficher les informations d'une note */}
            {selectedNote && (
                <NoteModal
                    note={selectedNote}
                    visible={noteModalInfoVisible}
                    setVisible={setNoteModalInfoVisible}
                ></NoteModal>
            )}
        </Page>
    );
}

// Section de l'accueil : titre (et action éventuelle) aligné sur le contenu
function Section(props: {
    title: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <View className="gap-3">
            <View className="min-h-9 flex-row items-center justify-between">
                <Text variant="subtitle" role="heading">
                    {props.title}
                </Text>
                {props.action}
            </View>
            <View className="gap-3">{props.children}</View>
        </View>
    );
}

// État vide d'une section : icône et phrase courte, sans carte
function EmptyRow(props: { icon: LucideIcon; children: React.ReactNode }) {
    return (
        <View className="flex-row items-center gap-3 rounded-2xl border border-border px-4 py-4">
            <Icon as={props.icon} className="size-5 text-muted-foreground" />
            <Text variant="body" tone="muted" className="flex-1">
                {props.children}
            </Text>
        </View>
    );
}
