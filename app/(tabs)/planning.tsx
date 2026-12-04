import { StyleSheet, View, RefreshControl } from "react-native";
import { Text } from "@/components/Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { useMemo, useState } from "react";
import PlanningList from "@/components/planning/PlanningList";
import PlanningWeek from "@/components/planning/PlanningWeek";
import { PlanningEvent } from "@/webAurion/utils/types";
import {
    formatDate,
    getCloserMonday,
    getDayNumberInWeek,
    getEndDate,
    isSameWorkWeek,
    isToday,
    weekFromNow
} from "@/utils/date";
import { MaterialIcons } from "@expo/vector-icons";
import { AnimatedPressable, Toggle } from "@/components/Buttons";
import EventModal from "@/components/modals/EventModal";
import { findEvent } from "@/utils/planning";
import { usePlanningStore } from "@/stores/webaurionStore";
import { useSyncStore } from "@/stores/syncStore";
import { syncData } from "@/services/syncService";
import { SyncBadge } from "@/components/Sync";
import { Page, PageHeader } from "@/components/Page";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { useRouter } from "expo-router";
import { updatePlanning } from "@/services/syncService";

export default function PlanningScreen() {
    const router = useRouter();
    const { planning } = usePlanningStore();
    const { syncStatus } = useSyncStore();
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const timeStyles = useMemo(() => createTimeStyles(colors), [colors]);

    const [planningView, setPlanningView] = useState<"list" | "week">("list");

    const [selectedMonday, setSelectedMonday] = useState(
        getCloserMonday(new Date())
    );
    const [selectedDayIndex, setSelectedDayIndex] = useState(
        getDayNumberInWeek(new Date())
    );

    const [selectedEvent, setSelectedEvent] = useState<PlanningEvent | null>();

    // Fonction pour changer la semaine affichée
    const handleWeekChange = (previous: boolean) => {
        // Calcul de la nouvelle date
        const closestMonday = getCloserMonday(new Date());
        let newDate = new Date(selectedMonday);
        newDate.setDate(newDate.getDate() + (previous ? -7 : 7));
        if (previous && newDate < closestMonday) {
            newDate = closestMonday;
        }

        // Mise à jour des states locaux
        setSelectedMonday(newDate);
        setSelectedDayIndex(
            isSameWorkWeek(newDate) ? getDayNumberInWeek(new Date()) : 0
        );

        // Mise à jour du planning déclenchée après avoir déterminé la date
        const offset = weekFromNow(getCloserMonday(new Date()), newDate);
        updatePlanning(offset);
    };

    return (
        <Page
            style={styles.container}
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
            <SyncBadge />

            {/* En tête de la page */}
            <PageHeader title="Mes cours">
                <Toggle
                    stateList={[
                        {
                            label: "Voir la semaine",
                            icon: "calendar-month"
                        },
                        { label: "Voir la journée", icon: "event-note" }
                    ]}
                    state={planningView === "list" ? 0 : 1}
                    setState={(currentState) => {
                        //On retourne à la semaine actuelle lors du clic sur le bouton
                        setSelectedMonday(getCloserMonday(new Date()));
                        //On met à jour la vue du planning
                        setPlanningView(currentState === 0 ? "week" : "list");
                    }}
                />
            </PageHeader>

            <AnimatedPressable
                accessibilityRole="button"
                accessibilityLabel="Salles, consulter les occupations connues"
                onPress={() => router.push("../rooms")}
                style={[styles.roomsButton, styles.responsiveContainer]}
            >
                <MaterialIcons
                    name="meeting-room"
                    size={26}
                    color={colors.primary}
                />
                <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontSize: 16, fontWeight: "600" }}>
                        Salles
                    </Text>
                    <Text style={{ fontSize: 12, color: colors.gray }}>
                        Consulter les occupations connues
                    </Text>
                </View>
                <MaterialIcons
                    name="chevron-right"
                    size={24}
                    color={colors.primary}
                />
            </AnimatedPressable>

            {/* Sélecteur de date */}
            <View style={[timeStyles.container, styles.responsiveContainer]}>
                {/* Sélecteur de semaine */}
                <View style={timeStyles.weekBox}>
                    {/* Flèche pour reculer d'une semaine */}
                    <AnimatedPressable
                        onPress={() => handleWeekChange(true)}
                        disabled={isSameWorkWeek(selectedMonday)}
                    >
                        <MaterialIcons
                            name="arrow-back"
                            style={[
                                timeStyles.weekArrow,
                                isSameWorkWeek(selectedMonday) &&
                                    timeStyles.weekArrowDisabled
                            ]}
                        />
                    </AnimatedPressable>
                    {/* Texte de la semaine sélectionnée */}
                    <Text style={timeStyles.weekText}>
                        Du{" "}
                        <Text style={timeStyles.weekImportant}>
                            {formatDate(selectedMonday)}
                        </Text>{" "}
                        au{" "}
                        <Text style={timeStyles.weekImportant}>
                            {formatDate(getEndDate(selectedMonday))}
                        </Text>
                    </Text>
                    {/* Flèche pour avancer d'une semaine */}
                    <AnimatedPressable onPress={() => handleWeekChange(false)}>
                        <MaterialIcons
                            name="arrow-forward"
                            style={timeStyles.weekArrow}
                        />
                    </AnimatedPressable>
                </View>

                {/* Sélecteur de jour */}
                <View style={timeStyles.daysBox}>
                    {["Lun", "Mar", "Mer", "Jeu", "Ven"].map(
                        (dayName, index) => {
                            const day = new Date(
                                selectedMonday.getTime() +
                                    index * 24 * 60 * 60 * 1000
                            );
                            return (
                                <AnimatedPressable
                                    style={timeStyles.daysButton}
                                    key={index}
                                    onPress={() => setSelectedDayIndex(index)}
                                    disabled={planningView === "week"}
                                >
                                    <Text
                                        style={[
                                            timeStyles.daysLabel,
                                            index === selectedDayIndex &&
                                                planningView === "list" &&
                                                timeStyles.daysLabelSelected
                                        ]}
                                    >
                                        {isToday(day)
                                            ? "Aujour."
                                            : `${dayName}. ${day
                                                  .getDate()
                                                  .toString()
                                                  .padStart(2, "0")}`}
                                    </Text>
                                </AnimatedPressable>
                            );
                        }
                    )}
                </View>
            </View>

            {planningView === "list" ? (
                <PlanningList
                    events={planning}
                    selectedDay={selectedDayIndex}
                    startDate={selectedMonday}
                    //Affiche les informations d'un cours dans une modal
                    setSelectedEvent={(planningEvent) => {
                        //Si c'est un congé, on affiche directement les informations
                        if (planningEvent.className === "CONGES") {
                            setSelectedEvent(planningEvent);
                        } else {
                            //Sinon on affiche les informations complètes de l'événement
                            setSelectedEvent(
                                findEvent(planning, planningEvent)
                            );
                        }
                    }}
                />
            ) : (
                <PlanningWeek
                    events={planning}
                    startDate={selectedMonday}
                    setSelectedEvent={(planningEvent) => {
                        setSelectedEvent(findEvent(planning, planningEvent));
                    }}
                />
            )}
            {/* Modal d'informations sur un cours */}

            {selectedEvent && (
                <EventModal
                    event={selectedEvent}
                    setVisible={() => setSelectedEvent(null)}
                    visible={selectedEvent != null}
                ></EventModal>
            )}
        </Page>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            gap: 25
        },
        roomsButton: {
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            padding: 16,
            minHeight: 64,
            borderRadius: 14,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border
        },
        responsiveContainer: {
            width: "100%",
            alignSelf: "center",
            maxWidth: getResponsiveMaxWidth()
        }
    });

const createTimeStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            gap: 10
        },

        //
        // Week selector
        //
        weekBox: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%"
        },
        weekArrow: {
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 5,
            fontSize: 28,
            textAlign: "center",
            borderRadius: 999,
            backgroundColor: colors.contrast,
            color: colors.white
        },
        weekArrowDisabled: {
            backgroundColor: colors.hexWithOpacity(colors.contrast, 0.5)
        },
        weekText: {
            fontSize: 18,
            fontWeight: 600,
            color: colors.gray
        },
        weekImportant: {
            fontSize: 18,
            fontWeight: 600,
            color: colors.black
        },
        //
        // Day selector
        //
        daysBox: {
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 3,
            width: "100%"
        },
        daysButton: {
            flex: 1
        },
        daysLabel: {
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 5,
            paddingVertical: 8,
            borderRadius: 8,
            textAlign: "center",
            fontSize: 12,
            fontWeight: 600
        },
        daysLabelSelected: {
            backgroundColor: colors.contrast,
            borderColor: colors.contrast,
            color: colors.white
        }
    });
