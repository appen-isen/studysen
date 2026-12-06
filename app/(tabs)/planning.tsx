import { StyleSheet, View, RefreshControl } from "react-native";
import { Text } from "@/components/Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { textStyle } from "@/constants/tokens";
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
import { findEvent, getVisibleWeekDays } from "@/utils/planning";
import { usePlanningStore } from "@/stores/webaurionStore";
import { syncData, updatePlanning } from "@/services/syncService";
import { Page, PageHeader } from "@/components/Page";
import { getResponsiveMaxWidth } from "@/utils/responsive";

export default function PlanningScreen() {
    const { planning } = usePlanningStore();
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

    // Lundi → vendredi, plus le samedi s'il a des cours cette semaine
    const weekDays = useMemo(
        () => getVisibleWeekDays(planning, selectedMonday),
        [planning, selectedMonday]
    );
    // Samedi masqué : on retombe sur le dernier jour affiché
    const dayIndex = Math.min(selectedDayIndex, weekDays.length - 1);

    // Fonction pour changer la semaine affichée
    const handleWeekChange = (previous: boolean) => {
        // Calcul de la nouvelle date (navigation libre, semaines passées comprises)
        let newDate = new Date(selectedMonday);
        newDate.setDate(newDate.getDate() + (previous ? -7 : 7));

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

            {/* Sélecteur de date */}
            <View style={[timeStyles.container, styles.responsiveContainer]}>
                {/* Sélecteur de semaine */}
                <View style={timeStyles.weekBox}>
                    {/* Flèche pour reculer d'une semaine */}
                    <AnimatedPressable onPress={() => handleWeekChange(true)}>
                        <MaterialIcons
                            name="arrow-back"
                            style={timeStyles.weekArrow}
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
                            {formatDate(
                                getEndDate(selectedMonday, weekDays.length)
                            )}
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

                {/* Sélecteur de jour : une ligne de texte, lun → ven (ou sam) */}
                <View style={timeStyles.daysBox}>
                    {weekDays.map((dayName, index) => {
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
                                        index === dayIndex &&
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
                    })}
                </View>
            </View>

            {planningView === "list" ? (
                <PlanningList
                    events={planning}
                    selectedDay={dayIndex}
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
                    dayCount={weekDays.length}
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
            // 28 + 2 × 8 = 44 pt de cible tactile
            padding: 8,
            fontSize: 28,
            textAlign: "center",
            color: colors.foreground
        },
        weekText: {
            ...textStyle("subtitle"),
            color: colors.muted
        },
        weekImportant: {
            ...textStyle("subtitle"),
            color: colors.foreground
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
        // Jours en texte simple ; le jour choisi est coloré et souligné
        daysLabel: {
            ...textStyle("caption"),
            fontWeight: "600",
            color: colors.foreground,
            borderBottomWidth: 2,
            borderBottomColor: "transparent",
            paddingHorizontal: 4,
            paddingVertical: 10,
            textAlign: "center"
        },
        daysLabelSelected: {
            color: colors.primary,
            borderBottomColor: colors.primary
        }
    });
