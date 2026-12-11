import { useEffect, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Sparkles, Wrench, type LucideIcon } from "lucide-react-native";
import { Sheet } from "@/components/Sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { ReleaseNote } from "@/constants/releaseNotes";
import {
    latestReleaseNotes,
    markReleaseNotesSeen,
    takeLaunchReleaseNotes
} from "@/services/releaseNotes";
import useSettingsStore from "@/stores/settingsStore";

// Liste d'une catégorie : icône à gauche de chaque ligne, sur une seule colonne
function NoteList({
    title,
    icon,
    items
}: {
    title: string;
    icon: LucideIcon;
    items: string[];
}) {
    if (items.length === 0) return null;
    return (
        <View className="gap-3">
            <Text variant="label" tone="muted" accessibilityRole="header">
                {title}
            </Text>
            {items.map((item) => (
                <View key={item} className="flex-row gap-3">
                    <Icon
                        as={icon}
                        className="mt-0.5 size-[18px] text-primary"
                    />
                    <Text className="flex-1">{item}</Text>
                </View>
            ))}
        </View>
    );
}

// Une version : son numéro, puis les nouveautés et les corrections
function ReleaseSection({ note }: { note: ReleaseNote }) {
    return (
        <View className="gap-5">
            <Text variant="subtitle" accessibilityRole="header">
                Version {note.version}
            </Text>
            <NoteList title="Nouveau" icon={Sparkles} items={note.features} />
            <NoteList title="Corrigé" icon={Wrench} items={note.fixes} />
        </View>
    );
}

// Nouveautés de la mise à jour : fiche ouverte au premier lancement après une
// mise à jour (voir services/releaseNotes.ts), ou depuis Réglages > Aide
export default function WhatsNew() {
    const router = useRouter();
    const { from } = useLocalSearchParams<{ from?: string }>();
    const launch = from === "launch";
    const setSettings = useSettingsStore((state) => state.setSettings);
    const { height } = useWindowDimensions();
    // Lue une seule fois : la liste ne change pas pendant que la fiche est ouverte
    const [notes] = useState(() => {
        const fromLaunch = launch ? takeLaunchReleaseNotes() : [];
        return fromLaunch.length ? fromLaunch : latestReleaseNotes();
    });

    // Vue dès qu'elle s'affiche : fermée par un glissement, elle ne revient pas
    useEffect(() => {
        if (launch) markReleaseNotesSeen();
    }, [launch]);

    const close = () => router.back();

    return (
        <Sheet visible={true} setVisible={close}>
            <View className="gap-6 px-5 pb-6 pt-2">
                <Text variant="heading" accessibilityRole="header">
                    Nouveautés
                </Text>

                <ScrollView
                    style={{ maxHeight: height * 0.55 }}
                    contentContainerClassName="gap-8"
                    showsVerticalScrollIndicator={false}
                >
                    {notes.length === 0 ? (
                        <Text tone="muted">
                            Aucune nouveauté pour cette version.
                        </Text>
                    ) : (
                        notes.map((note) => (
                            <ReleaseSection key={note.version} note={note} />
                        ))
                    )}
                </ScrollView>

                <View className="gap-2">
                    <Button size="lg" onPress={close}>
                        <Text>Continuer</Text>
                    </Button>
                    {launch && (
                        <Button
                            size="lg"
                            variant="ghost"
                            onPress={() => {
                                setSettings("showReleaseNotes", false);
                                close();
                            }}
                        >
                            <Text>Ne plus afficher</Text>
                        </Button>
                    )}
                </View>
            </View>
        </Sheet>
    );
}
