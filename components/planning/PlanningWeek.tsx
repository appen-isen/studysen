import { PlanningEvent } from "@/webAurion/utils/types";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Text } from "../Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import {
    getPlanningEventLabel,
    groupEventsByDay,
    updatePlanningForListMode
} from "@/utils/planning";
import {
    formatDateToLocalTime,
    getParisHourFraction,
    getWorkdayFromOffset,
    WEEK_DAY_LABELS
} from "@/utils/date";
import { AnimatedPressable } from "../Buttons";
import { getSubjectColor } from "@/utils/colors";
import {
    fitFontSize,
    getResponsiveMaxWidth,
    getResponsivePadding
} from "@/utils/responsive";
import { getCardStyle } from "@/constants/Styles";
import { useMemo, useState } from "react";

// Fenêtre horaire visible (8h -> 19h)
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
// Hauteur minimale pour conserver un événement cliquable
const MIN_EVENT_HEIGHT = 28;
// Espacement horizontal entre deux événements superposés
const COLUMN_GAP = 8;
const HOUR_IN_MS = 1000 * 60 * 60;
// Colonne des heures
const HOURS_WIDTH = getResponsivePadding() - 2;
// Marge intérieure et espacement horizontal dans un événement
const EVENT_PADDING = 2;
const TAG_GAP = 2;

type EventLayout = {
    top: number;
    height: number;
    left: number;
    width: number;
    durationInHours: number;
};

type PositionedEvent = {
    event: PlanningEvent;
    layout: EventLayout;
};

type EventMeta = {
    event: PlanningEvent;
    start: number;
    end: number;
    column: number;
};

function positionDayEvents(
    events: PlanningEvent[] = [],
    pixelPerHour: number,
    columnWidth: number
): PositionedEvent[] {
    if (!pixelPerHour || !columnWidth) return [];

    const sortedEvents = [...events]
        .filter((event) => event.id !== "blank")
        .sort(
            (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
        );

    if (!sortedEvents.length) return [];

    const positioned: PositionedEvent[] = [];
    let active: EventMeta[] = [];
    let currentGroup: EventMeta[] = [];

    // Lorsque tous les événements concurrents sont terminés, on distribue la largeur disponible
    const flushGroup = () => {
        if (!currentGroup.length) return;

        const maxColumn = currentGroup.reduce(
            (acc, meta) => Math.max(acc, meta.column),
            0
        );
        const columns = maxColumn + 1;
        const availableWidth = Math.max(columnWidth - 2, 0);
        const columnGap = columns > 1 ? COLUMN_GAP : 0;
        const widthPx =
            columns > 0
                ? (availableWidth - columnGap * (columns - 1)) / columns
                : availableWidth;
        const totalHeight = HOURS.length * pixelPerHour;

        currentGroup.forEach((meta) => {
            const durationInHours = Math.max(
                (meta.end - meta.start) / HOUR_IN_MS,
                0
            );
            const rawHeight = Math.max(
                durationInHours * pixelPerHour,
                MIN_EVENT_HEIGHT
            );
            const startHour = getParisHourFraction(meta.start);
            const offsetInHours = Math.max(0, startHour - HOURS[0]);
            const top = offsetInHours * pixelPerHour;
            const height = Math.min(rawHeight, Math.max(totalHeight - top, 0));
            const leftValue = meta.column * (widthPx + columnGap);

            positioned.push({
                event: meta.event,
                layout: {
                    top,
                    height,
                    left: leftValue,
                    width: Math.max(widthPx, 0),
                    durationInHours
                }
            });
        });

        currentGroup = [];
    };

    sortedEvents.forEach((event) => {
        const start = new Date(event.start).getTime();
        const end = new Date(event.end).getTime();

        // On retire les événements dont la plage horaire est passée
        active = active.filter((meta) => meta.end > start);

        if (!active.length && currentGroup.length) {
            flushGroup();
        }

        const usedColumns = active.map((meta) => meta.column);
        let column = 0;
        while (usedColumns.includes(column)) {
            column += 1;
        }

        const meta: EventMeta = { event, start, end, column };
        currentGroup.push(meta);
        active.push(meta);
    });

    flushGroup();

    return positioned;
}

export default function PlanningWeek(props: {
    events: PlanningEvent[];
    startDate: Date;
    // Nombre de jours affichés dans l'en-tête (5, ou 6 avec le samedi)
    dayCount?: number;
    setSelectedEvent: (event: PlanningEvent) => void;
}) {
    const dayCount = props.dayCount ?? WEEK_DAY_LABELS.length;
    const colors = useColors();
    const calendarStyles = useMemo(
        () => createCalendarStyles(colors),
        [colors]
    );
    // Regroupement par jour uniquement quand la liste change
    const planning = useMemo(
        () => groupEventsByDay(updatePlanningForListMode(props.events)),
        [props.events]
    );

    // Mesure du conteneur pour convertir les heures en pixels
    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
    const PIXEL_PER_HOUR = containerSize.height / HOURS.length;
    // Une colonne par jour de l'en-tête
    const DAY_COLUMN_WIDTH = containerSize.width / dayCount;

    function handleLayout(e: LayoutChangeEvent) {
        const { height, width } = e.nativeEvent.layout;
        setContainerSize((prev) => {
            const nextHeight = height > 0 ? height : prev.height;
            const nextWidth = width > 0 ? width : prev.width;
            if (
                Math.abs(prev.height - nextHeight) < 1 &&
                Math.abs(prev.width - nextWidth) < 1
            ) {
                return prev;
            }
            return { height: nextHeight, width: nextWidth };
        });
    }

    return (
        <View style={calendarStyles.container} onLayout={handleLayout}>
            <View style={calendarStyles.hoursBox}>
                {HOURS.map((hour) => (
                    <Text
                        key={hour}
                        allowFontScaling={false}
                        numberOfLines={1}
                        style={[
                            calendarStyles.hourLabel,
                            { height: PIXEL_PER_HOUR }
                        ]}
                    >
                        {hour < 10 ? `0${hour}` : hour}
                    </Text>
                ))}
            </View>
            {/* For each days of the week */}
            {WEEK_DAY_LABELS.slice(0, dayCount).map((_, offset) => (
                <View style={calendarStyles.dayColumn} key={offset}>
                    {PIXEL_PER_HOUR > 0 &&
                        DAY_COLUMN_WIDTH > 0 &&
                        positionDayEvents(
                            planning[
                                getWorkdayFromOffset(props.startDate, offset)
                            ],
                            PIXEL_PER_HOUR,
                            DAY_COLUMN_WIDTH
                        ).map(({ event, layout }) => (
                            // For each events of the day
                            <WeekEvent
                                key={`${event.id}-${event.start}`}
                                event={event}
                                layout={layout}
                                onPress={props.setSelectedEvent}
                            />
                        ))}
                </View>
            ))}
        </View>
    );
}

export function WeekEvent(props: {
    event: PlanningEvent;
    onPress: (event: PlanningEvent) => void;
    layout: EventLayout;
}) {
    const colors = useColors();
    const eventStyles = useMemo(() => createEventStyles(colors), [colors]);
    const startHour = formatDateToLocalTime(props.event.start);
    const endHour = formatDateToLocalTime(props.event.end);

    const durationInHours = props.layout.durationInHours;
    const isVeryShort = durationInHours <= 0.5;

    // Cours d'une heure ou moins : espacement réduit pour ne pas rogner les horaires
    const isShort = durationInHours <= 1;

    // Largeur de l'événement sans ses bordures de 1
    const innerWidth = props.layout.width - 2;
    // Légère réduction des matières longues
    const label = getPlanningEventLabel(props.event, false);
    const labelFontSize = fitFontSize(
        label,
        innerWidth,
        7.5,
        isVeryShort ? 9 : 10
    );
    // Les deux horaires se partagent la largeur et doivent toujours être entiers
    const timeFontSize = fitFontSize(
        startHour,
        (innerWidth - EVENT_PADDING * 2 - TAG_GAP) / 2,
        7,
        10
    );

    // Si l'événement est vide alors on affiche une case vide
    if (props.event.id === "blank") {
        return (
            <View
                style={[
                    eventStyles.blankEvent,
                    { height: props.layout.height }
                ]}
            />
        );
    }

    return (
        <AnimatedPressable
            style={[
                eventStyles.container,
                {
                    height: props.layout.height,
                    top: props.layout.top,
                    left: props.layout.left,
                    width: props.layout.width,
                    // On utilise la position verticale comme z-index pour éviter les recouvrements visuels
                    zIndex: Math.round(props.layout.top)
                }
            ]}
            onPress={() => props.onPress && props.onPress(props.event)}
            scale={0.9}
        >
            <View
                style={[
                    eventStyles.content,
                    isShort && { gap: 2 },
                    // Mode compact: seulement le texte pour les très courts événements
                    isVeryShort && {
                        paddingVertical: 0,
                        gap: 0,
                        justifyContent: "center"
                    }
                ]}
            >
                {!isVeryShort && (
                    // Bandeau de couleur de la matière
                    <View
                        style={[
                            eventStyles.colorBar,
                            {
                                backgroundColor: getSubjectColor(
                                    props.event.subject
                                )
                            }
                        ]}
                    />
                )}
                <Text
                    style={[eventStyles.subject, { fontSize: labelFontSize }]}
                    allowFontScaling={false}
                    numberOfLines={1}
                >
                    {label}
                </Text>

                {/* On affiche l'heure de début et de fin de l'événement si la durée est supérieure à 45 minutes */}
                {durationInHours > 0.75 && (
                    <View style={eventStyles.tags}>
                        <Text
                            style={[
                                eventStyles.tag,
                                eventStyles.tagLight,
                                { fontSize: timeFontSize }
                            ]}
                            allowFontScaling={false}
                            numberOfLines={1}
                        >
                            {startHour}
                        </Text>
                        <Text
                            style={[
                                eventStyles.tag,
                                eventStyles.tagLight,
                                { fontSize: timeFontSize }
                            ]}
                            allowFontScaling={false}
                            numberOfLines={1}
                        >
                            {endHour}
                        </Text>
                    </View>
                )}

                {/* On affiche la salle si l'événement dure plus d'une heure */}
                {durationInHours > 1 && (
                    <View style={eventStyles.tags}>
                        <Text
                            style={[eventStyles.tag, eventStyles.tagBlack]}
                            numberOfLines={1}
                        >
                            {props.event.room}
                        </Text>
                    </View>
                )}
            </View>
        </AnimatedPressable>
    );
}

const createCalendarStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            flex: 6,
            width: "100%",
            maxWidth: getResponsiveMaxWidth(),
            alignSelf: "center",
            marginHorizontal: "auto",
            flexDirection: "row",
            gap: 3
        },
        dayColumn: {
            flex: 1,
            position: "relative",
            height: "100%",
            paddingHorizontal: 1
        },
        hoursBox: {
            position: "absolute",
            left: -HOURS_WIDTH,
            width: HOURS_WIDTH,
            alignItems: "center",
            justifyContent: "space-between"
        },
        hourLabel: {
            borderTopWidth: 1,
            borderColor: colors.border,
            color: colors.muted,
            width: "100%",
            boxSizing: "border-box",
            paddingTop: 5,
            fontSize: 13,
            fontWeight: 400,
            textAlign: "center"
        }
    });

const createEventStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            position: "absolute",
            alignItems: "center",
            ...getCardStyle(colors),
            backgroundColor: colors.background,
            borderRadius: 10,
            width: "100%",
            overflow: "hidden"
        },
        content: {
            flex: 1,
            width: "100%",
            alignItems: "center",
            paddingVertical: 10,
            gap: 5
        },
        colorBar: {
            width: 32,
            height: 8,
            marginTop: -13,
            borderRadius: 999
        },
        subject: {
            fontWeight: "bold",
            textAlign: "center"
        },
        tags: {
            width: "100%",
            paddingHorizontal: EVENT_PADDING,
            flexDirection: "row",
            alignItems: "center",
            gap: TAG_GAP
        },
        tag: {
            fontSize: 10,
            borderRadius: 2,
            flex: 1,
            textAlign: "center"
        },
        tagLight: {
            backgroundColor: colors.surface
        },
        tagBlack: {
            backgroundColor: colors.contrast,
            color: colors.white
        },
        blankEvent: {
            width: "100%",
            backgroundColor: "transparent"
        }
    });
