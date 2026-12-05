import { Note } from "@/webAurion/utils/types";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { useMemo } from "react";
import { Text } from "./Texts";
import { truncateString } from "@/utils/planning";
import { getSubjectName } from "@/utils/notes";
import { ColorPalette } from "@/constants/Colors";
import { radius, textStyle } from "@/constants/tokens";
import useColors from "@/hooks/useColors";
import { getColorFromNoteCode } from "@/utils/colors";

// Composant qui réprésente une note
export function NoteElement(props: {
    note: Note;
    onPress: (note: Note) => void;
}) {
    const { note } = props;
    const subjectName = getSubjectName(note.subject);
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <TouchableOpacity
            style={styles.container}
            onPress={() => props.onPress(note)}
        >
            {/* Contenu de gauche */}
            <View style={styles.titleBox}>
                {/* Barre de couleur de la matière */}
                <View
                    style={[
                        styles.noteBar,
                        {
                            backgroundColor: getColorFromNoteCode(note.code)
                        }
                    ]}
                ></View>
                {/* Nom de la matière */}
                <Text style={styles.subjectText}>
                    {truncateString(subjectName, 28)}
                </Text>
            </View>
            {/* Contenu de droite*/}
            <View style={styles.infoBox}>
                {/* Date de la note */}
                <Text style={styles.noteDate}>{note.date}</Text>
                {/* Valeur de la note */}
                <View style={styles.noteValueBox}>
                    <Text style={styles.noteValue}>
                        {note.note.replace(".", ",")}
                    </Text>
                </View>
            </View>
        </TouchableOpacity>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            flexDirection: "row",
            width: "100%",
            minHeight: 48
        },
        titleBox: {
            width: "60%",
            flexDirection: "row",
            alignItems: "center",
            gap: 10
        },
        infoBox: {
            width: "40%",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 10
        },
        noteBar: {
            width: 4,
            height: "60%",
            borderRadius: radius.full
        },
        subjectText: {
            ...textStyle("bodyMedium"),
            flexShrink: 1
        },
        noteDate: {
            ...textStyle("caption"),
            color: colors.muted
        },
        // Valeur de la note dans une pilule
        noteValueBox: {
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            justifyContent: "center",
            alignItems: "center",
            minWidth: 52,
            height: 30,
            paddingHorizontal: 10
        },
        noteValue: {
            ...textStyle("bodyBold")
        }
    });
