import { Note } from "@/webAurion/utils/types";
import { View, StyleSheet } from "react-native";
import { useMemo } from "react";
import { Text } from "../Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { radius, textStyle } from "@/constants/tokens";
import { Sheet } from "../Sheet";
import { MaterialIcons } from "@expo/vector-icons";
import { getColorFromNoteCode, getIconFromNoteCode } from "@/utils/colors";

type NoteModalProps = {
    visible: boolean;
    setVisible: (visible: boolean) => void;
    note: Note;
};
export default function NoteModal(props: NoteModalProps) {
    const { note, visible, setVisible } = props;
    const colors = useColors();
    const popupStyles = useMemo(() => createPopupStyles(colors), [colors]);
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
                            backgroundColor: getColorFromNoteCode(note.code)
                        }
                    ]}
                >
                    <MaterialIcons
                        name={getIconFromNoteCode(note.code)}
                        size={14}
                    />
                </View>
                <View>
                    <Text style={popupStyles.headerTitle}>{note.subject}</Text>
                </View>
            </View>
            <View style={popupStyles.fieldBox}>
                <Text style={popupStyles.fieldTitle}>Note</Text>
                <Text style={[popupStyles.fieldTag, popupStyles.fieldTagBold]}>
                    {note.note === "-" && note.description
                        ? note.description
                        : note.note}
                </Text>
            </View>
            <View style={popupStyles.fieldBox}>
                <Text style={popupStyles.fieldTitle}>Date</Text>
                <Text style={[popupStyles.fieldTag, popupStyles.fieldTagLight]}>
                    {note.date}
                </Text>
            </View>

            <View>
                <Text style={popupStyles.fieldTitle}>Correcteur</Text>
                <Text style={popupStyles.fieldValue}>{note.instructor}</Text>
            </View>
        </Sheet>
    );
}

const createPopupStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            padding: 20,
            gap: 20
        },
        headerBox: {
            flexDirection: "row",
            alignItems: "center",
            gap: 10
        },
        headerIcon: {
            width: 22,
            height: 22,
            borderRadius: 999,
            justifyContent: "center",
            alignItems: "center"
        },
        headerTitle: {
            ...textStyle("title"),
            flexShrink: 1
        },
        fieldTitle: {
            ...textStyle("caption"),
            color: colors.muted
        },
        fieldBox: {
            gap: 4,
            alignItems: "flex-start"
        },
        fieldValue: {
            ...textStyle("body")
        },
        // Étiquettes (note, coefficient...) en pilules
        fieldTag: {
            ...textStyle("label"),
            overflow: "hidden",
            paddingVertical: 4,
            paddingHorizontal: 12,
            borderRadius: radius.full,
            textAlign: "center"
        },
        fieldTagLight: {
            backgroundColor: colors.surface,
            color: colors.foreground
        },
        fieldTagBold: {
            backgroundColor: colors.surface,
            color: colors.foreground,
            fontWeight: "700"
        },
        fieldTagBlack: {
            backgroundColor: colors.primary,
            color: colors.primaryForeground
        }
    });
