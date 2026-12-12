import { View, StyleSheet } from "react-native";
import { Link, useRouter } from "expo-router";
import { Text, Bold } from "@/components/Texts";
import { Sheet } from "@/components/Sheet";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { textStyle } from "@/constants/tokens";
import { useMemo } from "react";
import { currentAppVersion } from "@/services/releaseNotes";
import { appVersionLabel } from "@/services/appUpdates";

//La page « À propos », présentée en fiche bas de page floutée (route transparentModal)
export default function Credits() {
    const router = useRouter();
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    // « 1.9.0 (3f8a2c1d) » : numéro de version et mise à jour installée
    const appVersion = appVersionLabel(currentAppVersion());
    return (
        <Sheet
            visible={true}
            setVisible={() => router.back()}
            sheetStyle={styles.sheetContent}
        >
            <Bold style={styles.sectionTitle}>À propos</Bold>
            {/* Information sur l'application */}
            <Text style={styles.paragraph}>
                <Text style={styles.important}>Studysen</Text> réunit votre
                emploi du temps, vos notes et la vie des clubs, en un coup
                d&apos;œil.
            </Text>
            <Text style={styles.paragraph}>
                Elle est développée par des étudiants, pour les étudiants, au
                sein du club <Bold>Appen</Bold>.
            </Text>
            <Text style={styles.paragraph}>
                Appen est le club informatique de l&apos;Institut supérieur
                d&apos;électronique et du numérique, à Nantes.
            </Text>
            <Text style={styles.paragraph}>
                Projet <Bold>open-source</Bold> : le code est public sur{" "}
                <Link
                    href={"https://github.com/appen-isen/studysen"}
                    style={styles.link}
                >
                    GitHub
                </Link>
                . Nous serons ravis d&apos;accueillir tout étudiant souhaitant
                contribuer et faire vivre ce projet commun.
            </Text>
            {/* Bureau : les deux rôles sur une ligne, nom sous le titre */}
            <Bold style={styles.sectionTitle}>Le bureau actuel</Bold>
            <View style={styles.bureauRow}>
                <View style={styles.bureauColumn}>
                    <Text style={styles.subtitle}>Président</Text>
                    <Text style={styles.bureauName}>Level Sony Dilane</Text>
                </View>
                <View style={styles.bureauColumn}>
                    <Text style={styles.subtitle}>Vice-président</Text>
                    <Text style={styles.bureauName}>Maxence ROY</Text>
                </View>
            </View>
            {/* Version installée */}
            {!!appVersion && (
                <Text style={styles.version}>Version {appVersion}</Text>
            )}
        </Sheet>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        sheetContent: {
            paddingHorizontal: 20,
            paddingBottom: 24,
            gap: 4
        },
        //Sections
        sectionTitle: {
            ...textStyle("title"),
            marginTop: 14
        },
        subtitle: {
            ...textStyle("subtitle"),
            color: colors.foreground,
            marginTop: 16
        },
        //Style de texte
        paragraph: {
            ...textStyle("body"),
            color: colors.foreground,
            marginTop: 10,
            textAlign: "justify"
        },
        important: {
            color: colors.foreground,
            fontWeight: "700"
        },
        link: {
            color: colors.primary,
            fontWeight: "bold",
            textDecorationLine: "underline"
        },
        // Bureau : les deux rôles sur une ligne, nom sous le titre
        bureauRow: {
            flexDirection: "row",
            gap: 16
        },
        bureauColumn: {
            flex: 1
        },
        bureauName: {
            ...textStyle("body"),
            color: colors.foreground,
            marginTop: 4
        },
        version: {
            ...textStyle("caption"),
            color: colors.muted,
            textAlign: "center",
            marginTop: 24
        }
    });
