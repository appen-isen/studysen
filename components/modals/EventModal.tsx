import { PlanningEvent } from "@/webAurion/utils/types";
import { View, StyleSheet, Linking } from "react-native";
import { Text } from "../Texts";
import { Skeleton } from "../ui/skeleton";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { textStyle } from "@/constants/tokens";
import { formatFullDate } from "@/utils/date";

import { Sheet } from "../Sheet";
import { MaterialIcons } from "@expo/vector-icons";
import { getSubjectColor, getSubjectIcon } from "@/utils/colors";
import { Button } from "../Buttons";
import { useCallback, useMemo } from "react";
import { getPlanningEventLabel } from "@/utils/planning";
import useEventDetails from "@/hooks/useEventDetails";

type EventModalProps = {
    visible: boolean;
    setVisible: (visible: boolean) => void;
    event: PlanningEvent;
};
export default function EventModal(props: EventModalProps) {
    const { event, visible, setVisible } = props;
    const colors = useColors();
    const popupStyles = useMemo(() => createPopupStyles(colors), [colors]);

    // Le détail complet n'est pas fourni avec l'emploi du temps :
    // on récupère la description à l'ouverture
    const { details, loading: detailsLoading } = useEventDetails(
        event,
        visible
    );

    // Extraire le lien de réunion s'il y en a un
    const { cleanText: learnersText, meetingLink } = useMemo(() => {
        if (!event.learners) {
            return {
                cleanText: "",
                meetingLink: undefined as string | undefined
            };
        }

        const TEAMS_LINK_REGEX =
            /\*\*lien\*\*(https?:\/\/[^$\s]+)\$\$lien\$\$/i;
        const match = event.learners.match(TEAMS_LINK_REGEX);
        const link = match?.[1];
        const cleanText = event.learners
            .replace(TEAMS_LINK_REGEX, "")
            .replace(/\s{2,}/g, " ")
            .trim();

        return { cleanText, meetingLink: link };
    }, [event.learners]);

    const handleOpenMeeting = useCallback(async () => {
        if (!meetingLink) return;
        try {
            const supported = await Linking.canOpenURL(meetingLink);
            if (supported) {
                await Linking.openURL(meetingLink);
            }
        } catch (error) {
            console.warn("Unable to open meeting link", error);
        }
    }, [meetingLink]);
    return (
        <Sheet
            sheetStyle={popupStyles.container}
            visible={visible}
            setVisible={setVisible}
        >
            <View style={popupStyles.headerBox}>
                <View
                    style={[
                        popupStyles.headerIcon,
                        {
                            backgroundColor: getSubjectColor(event.subject)
                        }
                    ]}
                >
                    <MaterialIcons
                        name={getSubjectIcon(event.subject)}
                        size={14}
                    />
                </View>
                <View style={popupStyles.headerContent}>
                    <Text style={popupStyles.headerTitle} numberOfLines={2}>
                        {getPlanningEventLabel(event)}
                    </Text>
                    {event.className !== "" && (
                        <Text style={popupStyles.headerSubtitle}>
                            {event.className}
                        </Text>
                    )}
                </View>
            </View>
            <View style={popupStyles.fieldBox}>
                <Text style={popupStyles.fieldTitle}>Date de début</Text>
                <Text style={[popupStyles.fieldTag, popupStyles.fieldTagLight]}>
                    {formatFullDate(new Date(event.start))}
                </Text>
            </View>
            <View style={popupStyles.fieldBox}>
                <Text style={popupStyles.fieldTitle}>Date de fin</Text>
                <Text style={[popupStyles.fieldTag, popupStyles.fieldTagLight]}>
                    {formatFullDate(new Date(event.end))}
                </Text>
            </View>
            <View style={popupStyles.fieldBox}>
                <Text style={popupStyles.fieldTitle}>Salle</Text>
                <Text style={[popupStyles.fieldTag, popupStyles.fieldTagRoom]}>
                    {event.room || "?"}
                </Text>
            </View>
            {/* Description du cours ; explicitement indiquée si absente */}
            <View>
                <Text style={popupStyles.fieldTitle}>Description</Text>
                {detailsLoading ? (
                    <View className="gap-2">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-2/3" />
                    </View>
                ) : (
                    <Text style={popupStyles.fieldValue}>
                        {details.description !== ""
                            ? details.description
                            : "Aucune description pour ce cours"}
                    </Text>
                )}
            </View>
            <View>
                <Text style={popupStyles.fieldTitle}>Assuré par</Text>
                <Text style={popupStyles.fieldValue}>
                    {event.instructors || "—"}
                </Text>
            </View>
            <View>
                <Text style={popupStyles.fieldTitle}>Pour les groupes</Text>
                <Text style={popupStyles.fieldValue}>
                    {learnersText || event.learners || "—"}
                </Text>
                {meetingLink && (
                    <Button
                        title="Rejoindre la réunion"
                        onPress={handleOpenMeeting}
                        style={popupStyles.meetingButton}
                        textStyle={popupStyles.meetingButtonText}
                    />
                )}
            </View>
        </Sheet>
    );
}

const createPopupStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            padding: 20,
            gap: 14
        },
        headerBox: {
            flexDirection: "row",
            alignItems: "flex-start",
            gap: 10
        },
        headerIcon: {
            width: 22,
            height: 22,
            marginTop: 3,
            borderRadius: 999,
            justifyContent: "center",
            alignItems: "center"
        },
        headerContent: {
            flex: 1
        },
        headerTitle: {
            ...textStyle("title")
        },
        headerSubtitle: {
            ...textStyle("caption"),
            color: colors.muted
        },
        fieldTitle: {
            ...textStyle("caption"),
            color: colors.muted
        },
        fieldValue: {
            ...textStyle("body")
        },
        fieldBox: {
            gap: 4,
            alignItems: "flex-start"
        },
        fieldTag: {
            ...textStyle("label"),
            paddingVertical: 5,
            paddingHorizontal: 10,
            borderRadius: 5
        },
        fieldTagLight: {
            backgroundColor: colors.surface
        },
        fieldTagRoom: {
            backgroundColor: colors.contrast,
            color: colors.white
        },
        meetingButton: {
            marginTop: 12,
            alignSelf: "flex-start"
        },
        meetingButtonText: {}
    });
