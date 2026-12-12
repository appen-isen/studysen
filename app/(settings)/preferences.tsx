import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Page, PageHeader } from "@/components/Page";
import { NotificationSettings } from "@/components/settings/NotificationSettings";
import {
    InfoRow,
    LinkRow,
    SettingsSection,
    SwitchRow,
    ValueRow
} from "@/components/settings/SettingRows";
import { ThemePopup, themeLabel } from "@/components/ThemePicker";
import { AccentPopup, accentLabel } from "@/components/AccentPicker";
import { PromoPopup } from "@/components/PromoPicker";
import { usePromoChoice, useStudentInfo } from "@/hooks/useStudentInfo";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import type { AvatarStyle } from "@/utils/avatar";
import { isFestiveSeason } from "@/utils/season";

// Origine de la promo affichée dans Réglages
const PROMO_SOURCE_LABELS: Record<string, string> = {
    choix: "Choisie par vous.",
    inscriptions: "D'après vos inscriptions.",
    planning: "D'après votre planning.",
    notes: "D'après vos notes.",
    none: "Pas encore récupérée."
};

// Choix de l'avatar affiché à la place de la photo masquée
const AVATAR_OPTIONS: { value: AvatarStyle; label: string }[] = [
    { value: "auto", label: "Automatique" },
    { value: "male", label: "Homme" },
    { value: "female", label: "Femme" },
    { value: "neutral", label: "Neutre" }
];

// Sous-option de « Masquer ma photo » (liste déroulante React Native Reusables) :
// décalée sous l'interrupteur, grisée et inactive tant que la photo est visible
function DefaultAvatarSetting({ enabled }: { enabled: boolean }) {
    const style = useSettingsStore((state) => state.settings.avatarStyle);
    const setSettings = useSettingsStore((state) => state.setSettings);
    const insets = useSafeAreaInsets();
    const selected =
        AVATAR_OPTIONS.find((option) => option.value === style) ??
        AVATAR_OPTIONS[0];

    return (
        <View
            className="min-h-14 flex-row items-center justify-between gap-4 pb-3 pl-4"
            accessibilityState={{ disabled: !enabled }}
        >
            <View className={cn("flex-1 gap-0.5", !enabled && "opacity-50")}>
                <Text variant="bodyMedium">Avatar par défaut</Text>
                <Text variant="bodySmall" tone="muted">
                    {style === "auto"
                        ? "Selon le sexe indiqué sur WebAurion."
                        : "Silhouette affichée à la place de la photo."}
                </Text>
            </View>
            <Select
                value={selected}
                onValueChange={(option) =>
                    option &&
                    setSettings("avatarStyle", option.value as AvatarStyle)
                }
                disabled={!enabled}
            >
                <SelectTrigger
                    className="min-w-36"
                    disabled={!enabled}
                    accessibilityLabel="Avatar par défaut"
                >
                    <SelectValue placeholder="Choisir" />
                </SelectTrigger>
                <SelectContent
                    insets={{
                        top: insets.top,
                        bottom: insets.bottom,
                        left: 16,
                        right: 16
                    }}
                    className="min-w-40"
                >
                    {AVATAR_OPTIONS.map((option) => (
                        <SelectItem
                            key={option.value}
                            value={option.value}
                            label={option.label}
                        >
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </View>
    );
}

// Réglages de l'application : notifications, affichage, aide
export default function Preferences() {
    const router = useRouter();
    const { preference, accentColor } = useTheme();
    const { settings, setSettings } = useSettingsStore();
    const [themeOpen, setThemeOpen] = useState(false);
    const [accentOpen, setAccentOpen] = useState(false);
    const [promoOpen, setPromoOpen] = useState(false);
    // Plusieurs promotions cette année (ex. A3 et FISA3) : l'étudiant choisit
    const { choices: promoChoices } = usePromoChoice();
    const { promo, promoSource } = useStudentInfo();
    const festiveSeason = isFestiveSeason();

    return (
        <Page scrollable>
            <View
                className="w-full gap-8 self-center pb-8"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader title="Réglages" returnTo="Profil" />

                {/* Promo affichée et son origine ; choix si plusieurs promotions */}
                <SettingsSection title="Scolarité">
                    {promoChoices.length > 1 ? (
                        <ValueRow
                            label="Ma promo"
                            description="Plusieurs promotions : touchez pour choisir."
                            value={promo ?? "À choisir"}
                            onPress={() => setPromoOpen(true)}
                        />
                    ) : (
                        <InfoRow
                            label="Ma promo"
                            description={
                                PROMO_SOURCE_LABELS[promoSource ?? "none"]
                            }
                            value={promo ?? "Inconnue"}
                        />
                    )}
                </SettingsSection>

                <NotificationSettings />

                <SettingsSection title="Affichage">
                    <ValueRow
                        label="Thème"
                        value={themeLabel(preference)}
                        onPress={() => setThemeOpen(true)}
                    />
                    <Separator />
                    <ValueRow
                        label="Couleur d'accentuation"
                        value={accentLabel(accentColor)}
                        onPress={() => setAccentOpen(true)}
                    />
                    <Separator />
                    <SwitchRow
                        label="Afficher l'onglet Profil"
                        description="Dans la barre en bas de l'écran."
                        checked={settings.profileInDock}
                        onChange={(checked) =>
                            setSettings("profileInDock", checked)
                        }
                    />
                    {/* Réglage visible seulement pendant les fêtes (1er déc. → 6 janv.) */}
                    {festiveSeason && (
                        <>
                            <Separator />
                            <SwitchRow
                                label="Décorations de saison"
                                description="Bonnet de Noël et neige au lancement, du 1er décembre au 6 janvier."
                                checked={settings.seasonalDecorations}
                                onChange={(checked) =>
                                    setSettings("seasonalDecorations", checked)
                                }
                            />
                        </>
                    )}
                    <Separator />
                    <SwitchRow
                        label="Masquer ma photo"
                        description="Un avatar s'affiche à la place."
                        checked={settings.hideProfilePhoto}
                        onChange={(checked) =>
                            setSettings("hideProfilePhoto", checked)
                        }
                    />
                    {/* Sous-option de « Masquer ma photo » : grisée tant que la photo est visible */}
                    <DefaultAvatarSetting enabled={settings.hideProfilePhoto} />
                    <Separator />
                    <SwitchRow
                        label="Nouveautés après une mise à jour"
                        description="Un résumé s'affiche au premier lancement."
                        checked={settings.showReleaseNotes}
                        onChange={(checked) =>
                            setSettings("showReleaseNotes", checked)
                        }
                    />
                    <Separator />
                    <SwitchRow
                        label="Masquer les absences"
                        description="Le détail reste caché jusqu'à ce que vous l'affichiez."
                        checked={settings.hideAbsences}
                        onChange={(checked) =>
                            setSettings("hideAbsences", checked)
                        }
                    />
                </SettingsSection>

                <SettingsSection title="Aide">
                    <LinkRow
                        icon="news"
                        label="Nouveautés"
                        onPress={() => router.push("/whats-new")}
                    />
                    <Separator />
                    <LinkRow
                        icon="help"
                        label="Signaler un bug"
                        onPress={() => router.push("/report")}
                    />
                </SettingsSection>
            </View>
            <ThemePopup
                visible={themeOpen}
                onClose={() => setThemeOpen(false)}
            />
            <AccentPopup
                visible={accentOpen}
                onClose={() => setAccentOpen(false)}
            />
            <PromoPopup
                visible={promoOpen}
                onClose={() => setPromoOpen(false)}
            />
        </Page>
    );
}
