import { AnimatedPressable, MultiToggle } from "@/components/Buttons";
import NoteModal from "@/components/modals/NoteModal";
import { Bold, Text } from "@/components/Texts";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { radius, textStyle } from "@/constants/tokens";
import { useNotesStore } from "@/stores/webaurionStore";
import { useStudentInfo } from "@/hooks/useStudentInfo";
import {
    calculateAverage,
    filterNotesBySemesterNumber,
    getCurrentSemester,
    getNoteSemesters,
    getStudentYear,
    isApprentice,
    semesterYear,
    getDSNumber,
    getSubjectNameFromGroup,
    groupNotesBySubject
} from "@/utils/notes";
import { Note, NotesList } from "@/webAurion/utils/types";
import { MaterialIcons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
    StyleSheet,
    TouchableOpacity,
    View,
    RefreshControl
} from "react-native";
import { Page, PageHeader } from "@/components/Page";
import { getColorFromNoteCode, getIconFromNoteCode } from "@/utils/colors";
import { Sheet } from "@/components/Sheet";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { getCardStyle } from "@/constants/Styles";
import { useSyncStore } from "@/stores/syncStore";
import { syncData } from "@/services/syncService";

export default function NotesScreen() {
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const infoStyles = useMemo(() => createInfoStyles(colors), [colors]);
    // Semestre choisi (S1 à S10) ; null : semestre en cours par défaut
    const [chosenSemester, setChosenSemester] = useState<number | null>(null);
    // Affichage de la modal d'information sur la moyenne
    const [infoVisible, setInfoVisible] = useState(false);
    // Récupération des notes
    const { notes } = useNotesStore();
    const { syncStatus } = useSyncStore();

    // État pour le pull-to-refresh
    const isRefreshing = syncStatus === "syncing";
    const onRefresh = () => {
        syncData();
    };

    // Cursus en 5 ans : S1 et S2 en 1re année... S9 et S10 en 5e année
    const semesters = useMemo(() => getNoteSemesters(notes), [notes]);
    // Alternance (FISA) : semestre de la note la plus récente, pas du calendrier
    const { promo } = useStudentInfo();
    const currentSemester = useMemo(
        () =>
            getCurrentSemester(notes, {
                apprentice: isApprentice(promo, notes),
                year: getStudentYear(promo)
            }),
        [notes, promo]
    );
    const selectedSemester = chosenSemester ?? currentSemester ?? 1;
    const selectedYear = semesterYear(selectedSemester);
    const years = [...new Set(semesters.map(semesterYear))];
    if (!years.includes(selectedYear)) years.push(selectedYear);
    years.sort((a, b) => a - b);
    const yearSemesters = [selectedYear * 2 - 1, selectedYear * 2];

    // Tableau des notes du semestre sélectionné
    const selectedNotes = groupNotesBySubject(
        filterNotesBySemesterNumber(notes, selectedSemester)
    )
        // Tri des matières par nombre de notes
        .sort((a, b) => b.notes.length - a.notes.length);
    const noteAverageValue = calculateAverage(selectedNotes);

    // Note sélectionnée pour l'affichage de la modal
    const [currentNote, setCurrentNote] = useState<Note | null>(null);
    const [noteModalInfoVisible, setNoteModalInfoVisible] = useState(false);

    return (
        <Page
            style={styles.container}
            scrollable={true}
            refreshControl={
                <RefreshControl
                    refreshing={isRefreshing}
                    onRefresh={onRefresh}
                    colors={[colors.primary]} // Android
                    tintColor={colors.primary} // iOS
                />
            }
        >
            <PageHeader title="Mes Notes" returnTo="Accueil"></PageHeader>
            <View style={styles.contentView}>
                {/* Année du cursus, quand les notes en couvrent plusieurs */}
                {years.length > 1 && (
                    <MultiToggle
                        options={years.map((year) => `Année ${year}`)}
                        selectedIndex={years.indexOf(selectedYear)}
                        onSelect={(index) => {
                            const year = years[index];
                            // Même place dans l'année (impair / pair) si possible
                            const odd = selectedSemester % 2 === 1;
                            setChosenSemester(odd ? year * 2 - 1 : year * 2);
                        }}
                    />
                )}
                {/* Sélecteur de semestre : les deux semestres de l'année */}
                <MultiToggle
                    options={yearSemesters.map((s) => `Semestre ${s}`)}
                    selectedIndex={yearSemesters.indexOf(selectedSemester)}
                    onSelect={(index) =>
                        setChosenSemester(yearSemesters[index])
                    }
                />
                {/* Affichage de la moyenne générale si des notes sont disponibles */}
                {selectedNotes.length > 0 && (
                    <View style={styles.noteAverageView}>
                        <View>
                            <Text style={styles.noteAverageTitle}>
                                MOYENNE GÉNÉRALE
                            </Text>
                            <Text style={styles.noteAverageValue}>
                                {noteAverageValue}
                            </Text>
                        </View>
                        <View>
                            {/* Bouton d'information */}
                            <AnimatedPressable
                                onPress={() => setInfoVisible(true)}
                                style={styles.noteAverageInfo}
                            >
                                <MaterialIcons
                                    name="info-outline"
                                    size={20}
                                    color={colors.black}
                                />
                                <Text>Détails</Text>
                            </AnimatedPressable>
                        </View>
                    </View>
                )}
                {/* Message si aucune note n'est disponible */}
                {selectedNotes.length === 0 && (
                    <View style={styles.noNoteContainer}>
                        <Text style={styles.noNoteText}>
                            Il n&apos;y a pas encore de notes pour ce semestre
                        </Text>
                    </View>
                )}
                {/* Notes par matière */}
                {selectedNotes.map((notesList, index) => (
                    <NotesGroup
                        notesList={notesList}
                        setCurrentNote={(note) => {
                            //On sélectionne la note pour l'affichage de la modal
                            setCurrentNote(note);
                            setNoteModalInfoVisible(true);
                        }}
                        key={`group-${notesList.code}-${index}`}
                    ></NotesGroup>
                ))}
                {/* Modal d'informations sur le calcul de la moyenne */}
                <Sheet
                    visible={infoVisible}
                    setVisible={setInfoVisible}
                    sheetStyle={infoStyles.container}
                >
                    <Text style={infoStyles.subtitle}>
                        Attention aux moyennes
                    </Text>
                    <Text style={infoStyles.paragraph}>
                        Les moyennes affichées <Bold>ne sont pas</Bold> vos
                        vraies moyennes !
                    </Text>
                    <Text style={infoStyles.paragraph}>
                        L&apos;application n&apos;a <Bold>pas accès</Bold> aux{" "}
                        <Bold>coefficients</Bold> de chaque note. Les
                        <Text style={infoStyles.important}> moyennes</Text> des
                        matières sont donc{" "}
                        <Text style={infoStyles.important}> erronées</Text>. Il
                        en va de même pour la <Bold>moyenne générale</Bold>{" "}
                        affichée.
                    </Text>
                    <Text style={infoStyles.paragraph}>
                        Ces moyennes sont donc uniquement affichées{" "}
                        <Text style={infoStyles.important}>
                            à titre indicatif
                        </Text>
                        .
                    </Text>
                </Sheet>
                {/* Modal pour afficher les informations d'une note */}
                {currentNote && (
                    <NoteModal
                        note={currentNote}
                        visible={noteModalInfoVisible}
                        setVisible={setNoteModalInfoVisible}
                    ></NoteModal>
                )}
            </View>
        </Page>
    );
}

// Composant pour afficher un groupe de notes
function NotesGroup(props: {
    notesList: NotesList;
    setCurrentNote: (note: Note) => void;
}) {
    const notes = props.notesList.notes;
    const colors = useColors();
    const notesGroupStyles = useMemo(
        () => createNotesGroupStyles(colors),
        [colors]
    );
    return (
        <View style={notesGroupStyles.container}>
            {/* En-tête du groupe de notes */}
            <View style={notesGroupStyles.header}>
                {/* Matière */}
                <View style={notesGroupStyles.headerSubject}>
                    {/* Icône de la matière */}
                    <View
                        style={[
                            notesGroupStyles.headerIcon,
                            {
                                backgroundColor: getColorFromNoteCode(
                                    props.notesList.code
                                )
                            }
                        ]}
                    >
                        <MaterialIcons
                            name={getIconFromNoteCode(props.notesList.code)}
                            size={20}
                        />
                    </View>
                    <Text style={notesGroupStyles.headerSubjectText}>
                        {getSubjectNameFromGroup(notes)}
                    </Text>
                </View>
                {/* Moyenne */}
                <View style={notesGroupStyles.headerAverage}>
                    <Text style={notesGroupStyles.headerAverageText}>
                        {calculateAverage([props.notesList])}
                    </Text>
                </View>
            </View>

            {notes.length > 0 && (
                <View style={notesGroupStyles.content}>
                    {/* Couleur de la matière */}
                    <View
                        style={[
                            notesGroupStyles.groupSeparator,
                            {
                                backgroundColor: getColorFromNoteCode(
                                    props.notesList.code
                                )
                            }
                        ]}
                    ></View>
                    <View style={notesGroupStyles.notesTable}>
                        {/* En-tête du tableau des notes */}
                        <View style={notesGroupStyles.noteRow}>
                            <View style={notesGroupStyles.noteCol}>
                                <Text style={notesGroupStyles.tableTitles}>
                                    NOM
                                </Text>
                            </View>
                            <View style={notesGroupStyles.noteCol}>
                                <Text style={notesGroupStyles.tableTitles}>
                                    DATE
                                </Text>
                            </View>
                            <View style={notesGroupStyles.noteCol}>
                                <Text style={notesGroupStyles.tableTitles}>
                                    NOTE
                                </Text>
                            </View>
                        </View>

                        {/* Notes */}
                        {notes.map((note, index) => (
                            <View
                                style={notesGroupStyles.noteContainer}
                                key={`note-container-${note.code}-${index}`}
                            >
                                {/* Barre de séparation entre les notes */}
                                <View
                                    style={notesGroupStyles.noteSeparator}
                                    key={`note-separator-${note.code}-${index}`}
                                ></View>
                                {/* Ligne de la note */}
                                <TouchableOpacity
                                    style={notesGroupStyles.noteRow}
                                    // Affichage de la modal au clic
                                    onPress={() => props.setCurrentNote(note)}
                                    key={`note-${note.code}-${index}`}
                                >
                                    {/* Nom du DS */}
                                    <View
                                        style={notesGroupStyles.noteCol}
                                        key={`note-col-name-${note.code}-${index}`}
                                    >
                                        <Text
                                            style={notesGroupStyles.noteName}
                                            key={`note-name-${note.code}-${index}`}
                                        >
                                            {getDSNumber(note.code)}
                                        </Text>
                                    </View>
                                    {/* Date de la note */}
                                    <View
                                        style={notesGroupStyles.noteCol}
                                        key={`note-col-date-${note.code}-${index}`}
                                    >
                                        <Text
                                            style={notesGroupStyles.noteDate}
                                            key={`note-date-${note.code}-${index}`}
                                        >
                                            {note.date}
                                        </Text>
                                    </View>
                                    {/* Valeur de la note */}
                                    <View
                                        style={notesGroupStyles.noteCol}
                                        key={`note-col-value-${note.code}-${index}`}
                                    >
                                        <Text
                                            style={notesGroupStyles.noteValue}
                                            key={`note-value-${note.code}-${index}`}
                                        >
                                            {note.note}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                </View>
            )}
        </View>
    );
}
const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            gap: 25
        },
        topbar: {
            flexDirection: "row",
            alignItems: "center"
        },
        backIcon: {
            fontSize: 40,
            margin: 20,
            color: colors.primary
        },
        contentView: {
            flex: 1,
            justifyContent: "flex-start",
            alignItems: "center"
        },
        title: {
            ...textStyle("heading"),
            color: colors.foreground
        },
        // Sélecteur de semestre
        semesterSelector: {
            marginTop: 10
        },
        selectorText: {
            ...textStyle("subtitle"),
            color: colors.foreground,
            marginVertical: 5
        },
        // Moyenne générale
        noteAverageView: {
            width: "100%",
            maxWidth: getResponsiveMaxWidth(),
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            ...getCardStyle(colors),
            padding: 20,
            marginTop: 30
        },
        noteAverageTitle: {
            ...textStyle("label"),
            color: colors.muted
        },
        // Valeur de la moyenne : chiffre principal de l'écran
        noteAverageValue: {
            ...textStyle("display"),
            color: colors.foreground,
            marginRight: 10
        },
        // Info sur la moyenne
        noteAverageInfo: {
            flexDirection: "row",
            justifyContent: "center",
            alignItems: "center",
            gap: 8,
            minHeight: 36,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            paddingHorizontal: 12,
            marginTop: 15
        },
        // Conteneur de la liste de notes
        scrollView: {
            width: "100%"
        },
        scrollContainer: {
            display: "flex",
            justifyContent: "flex-start",
            alignItems: "center",
            paddingBottom: 40,
            marginTop: 20
        },
        // Message si aucune note n'est disponible
        noNoteContainer: {
            marginTop: 40
        },
        noNoteText: {
            ...textStyle("body"),
            color: colors.muted,
            textAlign: "center"
        }
    });

// Styles pour le composant NotesGroup
const createNotesGroupStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            width: "100%",
            maxWidth: getResponsiveMaxWidth(),
            ...getCardStyle(colors),
            padding: 15,
            marginTop: 20
        },
        // En-tête du groupe de notes
        header: {
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center"
        },
        headerSubject: {
            flex: 1,
            flexDirection: "row",
            gap: 10,
            alignItems: "center"
        },
        // Textes de l'en-tête
        headerSubjectText: {
            flex: 1,
            ...textStyle("subtitle"),
            color: colors.foreground
        },
        headerIcon: {
            width: 30,
            height: 30,
            marginTop: 2,
            borderRadius: 999,
            justifyContent: "center",
            alignItems: "center"
        },
        // Moyenne de la matière dans une pilule pleine
        headerAverage: {
            backgroundColor: colors.primary,
            minWidth: 64,
            height: 36,
            paddingHorizontal: 12,
            borderRadius: radius.full,
            justifyContent: "center",
            alignItems: "center"
        },
        headerAverageText: {
            ...textStyle("bodyBold"),
            color: colors.primaryForeground
        },
        // Contenu du groupe de notes
        groupSeparator: {
            width: 4,
            height: "100%",
            borderRadius: 20
        },
        content: {
            flex: 1,
            width: "100%",
            flexDirection: "row",
            marginTop: 5
        },
        //Tableau des notes
        notesTable: {
            flex: 1,
            marginLeft: 15
        },
        tableTitles: {
            ...textStyle("caption"),
            color: colors.muted
        },
        noteRow: {
            flexDirection: "row",
            alignItems: "center"
        },
        noteCol: {
            flex: 1,
            paddingVertical: 5
        },
        noteSeparator: {
            height: StyleSheet.hairlineWidth,
            marginVertical: 4,
            backgroundColor: colors.border
        },
        noteContainer: {},
        noteName: {
            ...textStyle("bodyMedium"),
            color: colors.foreground
        },
        noteDate: {
            ...textStyle("caption"),
            color: colors.muted
        },
        // Note dans une pilule
        noteValue: {
            ...textStyle("bodyBold"),
            overflow: "hidden",
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            minWidth: 56,
            paddingVertical: 4,
            paddingHorizontal: 8,
            textAlign: "center"
        }
    });

// Styles pour la modal d'information de la moyenne
const createInfoStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            alignItems: "flex-start",
            padding: 20,
            gap: 20
        },
        subtitle: {
            ...textStyle("title"),
            color: colors.foreground
        },
        paragraph: {
            ...textStyle("body"),
            color: colors.muted
        },
        important: {
            color: colors.foreground,
            fontWeight: "700"
        },
        link: {
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            minHeight: 44,
            backgroundColor: colors.surface,
            paddingHorizontal: 16,
            borderRadius: radius.full
        }
    });
