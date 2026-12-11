import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { PlanningEvent } from "@/webAurion/utils/types";
import {
    FlatList,
    LayoutChangeEvent,
    ScrollView,
    StyleSheet,
    View
} from "react-native";
import { Text } from "@/components/Texts";
import {
    getPlanningEventLabel,
    groupEventsByDay,
    updatePlanningForListMode
} from "@/utils/planning";
import { formatDateToLocalTime, getWorkdayFromOffset } from "@/utils/date";
import { getSubjectColor, getSubjectIcon } from "@/utils/colors";
import { AnimatedPressable } from "../Buttons";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { getCardStyle } from "@/constants/Styles";
import { useState, useEffect, useMemo } from "react";
import { MaterialIcons } from "@expo/vector-icons";
import { radius, textStyle } from "@/constants/tokens";

export default function PlanningList(props: {
    events: PlanningEvent[];
    startDate: Date;
    selectedDay: number;
    setSelectedEvent: (event: PlanningEvent) => void;
}) {
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    // On groupe les événements par jour et on change le planning pour fonctionner avec le mode liste
    const planning = groupEventsByDay(updatePlanningForListMode(props.events));

    // Calcul de la date cible au format ISO (local)
    const selectedDateISO = getWorkdayFromOffset(
        props.startDate,
        props.selectedDay
    );

    // Liste contenant les hauteurs des éléments "ListEvent", handleLayout permet de les mettre à jour
    const [eventSizes, setEventSizes] = useState<{ [key: string]: number }>({});
    const handleLayout = (event: LayoutChangeEvent, key: string) => {
        const { height } = event.nativeEvent.layout;
        setEventSizes((prevSizes) => ({
            ...prevSizes,
            [key]: height
        }));
    };

    // Calcul de la hauteur de la barre de progression
    const getProgressBarHeight = () => {
        const now = new Date();
        let height: number = 0;
        for (let i = 0; i < planning[selectedDateISO].length; i++) {
            const event = planning[selectedDateISO][i];
            const key = `${event.id}-${event.start}`;
            // Si l'événement n'a pas encore commencé
            if (now < new Date(event.start)) {
                break;
                // Si l'événement est terminé
            } else if (now > new Date(event.end)) {
                height += eventSizes[key] || 0;
                const nextEvent = planning[selectedDateISO][i + 1];
                if (!nextEvent) break;
                // Si l'événement suivant a déjà commencé
                if (now >= new Date(nextEvent.start)) {
                    height += 15;
                    // Si l'événement suivant n'a pas encore commencé
                } else {
                    height +=
                        15 *
                        ((now.getTime() - new Date(event.end).getTime()) /
                            (new Date(nextEvent.start).getTime() -
                                new Date(event.end).getTime()));
                }
                // Si l'événement est en cours
            } else {
                height +=
                    (eventSizes[key] || 0) *
                    ((now.getTime() - new Date(event.start).getTime()) /
                        (new Date(event.end).getTime() -
                            new Date(event.start).getTime()));
                break;
            }
        }
        return height;
    };

    return (
        <ScrollView contentContainerStyle={styles.container}>
            {!planning[selectedDateISO] ? (
                <Text style={styles.noData}>Aucun événement à afficher</Text>
            ) : (
                <>
                    <View style={styles.timeBar}>
                        <View
                            style={[
                                styles.timeBarProgress,
                                { height: getProgressBarHeight() }
                            ]}
                        />
                    </View>
                    <FlatList
                        data={planning[selectedDateISO]}
                        keyExtractor={(item) => `${item.id}-${item.start}`}
                        renderItem={({ item }) => (
                            <ListEvent
                                event={item}
                                onPress={props.setSelectedEvent}
                                handleLayout={(e: LayoutChangeEvent) =>
                                    handleLayout(e, `${item.id}-${item.start}`)
                                }
                            />
                        )}
                        ItemSeparatorComponent={() => (
                            <View style={{ height: 15 }} />
                        )}
                        scrollEnabled={false}
                    />
                </>
            )}
        </ScrollView>
    );
}

// Libellé du badge quand le cours a lieu maintenant
const CURRENT_LABEL = "En cours";

// Le type d'événement (className FullCalendar) signale les évaluations
const EXAM_CLASSNAME =
    /epreuve|examen|partiel|\bds\b|dst|controle|rattrapage/i;

export function ListEvent(props: {
    event: PlanningEvent;
    onPress: (event: PlanningEvent) => void;
    handleLayout: (event: LayoutChangeEvent) => void;
}) {
    const [timeText, setTimeText] = useState("");
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);

    useEffect(() => {
        // On met à jour le texte de l'heure de l'événement
        const updateEventTime = () => {
            const now = new Date();
            const start = new Date(props.event.start);
            const end = new Date(props.event.end);
            if (now >= start && now <= end) {
                // L'événement est en cours
                setTimeText(CURRENT_LABEL);
            } else if (start > now) {
                const diffMinutes =
                    Math.floor((start.getTime() - now.getTime()) / 60000) + 1;
                // L'événement n'a pas encore commencé mais débute dans moins d'une heure
                if (diffMinutes <= 60) {
                    setTimeText(`Dans ${diffMinutes} min`);
                } else {
                    setTimeText("");
                }
            } else {
                setTimeText("");
            }
        };

        // Mise à jour du temps
        updateEventTime();

        // Mise à jour réuglière du temps toutes les minutes
        const interval = setInterval(updateEventTime, 10000);

        // Nettoyage de l'intervalle
        return () => clearInterval(interval);
    }, [props.event]);

    // Style pour le badge de l'événement en cours ou à venir dans X minutes
    const currentEventTextStyle = {
        ...styles.currentTimeText,
        ...(timeText !== CURRENT_LABEL ? styles.inXMinutesText : {})
    };
    return (
        <AnimatedPressable
            //On applique une bordure à gauche de la carte si l'événement est en cours
            style={[
                styles.eventBox,
                timeText === CURRENT_LABEL ? styles.currentEventBorder : {}
            ]}
            onPress={() => props.onPress(props.event)}
            onLayout={props.handleLayout}
            scale={0.9}
        >
            {/* Affichage du temps restant avant le début de l'événement */}
            {timeText !== "" && (
                <Text style={currentEventTextStyle}>{timeText}</Text>
            )}
            <View style={styles.headerBox}>
                <View
                    style={[
                        styles.headerIcon,
                        {
                            backgroundColor: getSubjectColor(
                                props.event.subject
                            )
                        }
                    ]}
                >
                    <MaterialIcons
                        name={getSubjectIcon(props.event.subject)}
                        size={13}
                    />
                </View>
                <Text style={styles.headerTitle}>
                    {getPlanningEventLabel(props.event)}
                </Text>
                {/* Type de séance ou épreuve à droite du nom ; rien pour un cours normal */}
                {EXAM_CLASSNAME.test(props.event.className) ? (
                    <Text style={[styles.tag, styles.tagExam]}>ÉPREUVE</Text>
                ) : (
                    !!props.event.className &&
                    props.event.className !== "COURS" && (
                        <Text style={[styles.tag, styles.tagPrimary]}>
                            {props.event.className.toUpperCase()}
                        </Text>
                    )
                )}
            </View>
            <View>
                <Text style={styles.fieldTitle}>Assuré par</Text>
                <Text style={styles.fieldValue}>{props.event.instructors}</Text>
            </View>
            <View style={styles.tagsBox}>
                <Text style={[styles.tag, styles.tagLight]}>
                    {formatDateToLocalTime(props.event.start)} —{" "}
                    {formatDateToLocalTime(props.event.end)}
                </Text>
                <Text style={[styles.tag, styles.tagBlack]}>
                    {props.event.room}
                </Text>
            </View>
        </AnimatedPressable>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            flexDirection: "row",
            width: "100%",
            maxWidth: getResponsiveMaxWidth(),
            alignSelf: "center",
            gap: 15
        },
        timeBar: {
            width: 4,
            backgroundColor: colors.lightGray,
            borderRadius: 999
        },
        timeBarProgress: {
            width: "100%",
            backgroundColor: colors.primary,
            borderRadius: 999
        },
        noData: {
            ...textStyle("body"),
            color: colors.muted,
            textAlign: "center",
            ...getCardStyle(colors),
            backgroundColor: colors.background,
            padding: 20,
            width: "100%"
        },
        // Carte d'un cours : fond du thème, bordure fine
        eventBox: {
            ...getCardStyle(colors),
            backgroundColor: colors.background,
            padding: 16,
            width: "100%",
            flexDirection: "column",
            justifyContent: "center",
            gap: 12
        },
        currentEventBorder: {
            borderColor: colors.foreground,
            borderWidth: 1.5
        },
        headerBox: {
            flexDirection: "row",
            alignItems: "center",
            gap: 10
        },
        headerTitle: {
            flex: 1,
            ...textStyle("subtitle")
        },
        headerIcon: {
            width: 20,
            height: 20,
            borderRadius: 999,
            justifyContent: "center",
            alignItems: "center"
        },
        // Affichage du temps restant avant le début de l'événement
        // Badge "En cours" / "Dans X min"
        currentTimeText: {
            ...textStyle("caption"),
            fontWeight: "700",
            alignSelf: "flex-start",
            overflow: "hidden",
            backgroundColor: colors.primary,
            color: colors.primaryForeground,
            borderRadius: radius.full,
            paddingVertical: 2,
            paddingHorizontal: 10
        },
        inXMinutesText: {
            color: colors.foreground,
            backgroundColor: colors.surface
        },
        // Affichage des informations de l'événement
        fieldTitle: {
            ...textStyle("caption"),
            color: colors.muted
        },
        fieldValue: {
            ...textStyle("bodySmall")
        },
        tagsBox: {
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8
        },
        tag: {
            ...textStyle("label"),
            overflow: "hidden",
            paddingVertical: 4,
            paddingHorizontal: 12,
            borderRadius: radius.full
        },
        tagLight: {
            backgroundColor: colors.surface,
            color: colors.foreground
        },
        tagBlack: {
            backgroundColor: colors.contrast,
            color: colors.white
        },
        tagPrimary: {
            backgroundColor: colors.primary,
            color: colors.primaryForeground
        },
        // Épreuve : rouge franc, c'est l'information à ne pas rater
        tagExam: {
            backgroundColor: colors.error,
            color: colors.primaryForeground,
            fontWeight: "700"
        }
    });
