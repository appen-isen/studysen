import { Page, PageHeader } from "@/components/Page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Text, type TextTone } from "@/components/ui/text";
import { typography, type TypographyVariant } from "@/constants/tokens";
import { useTheme, type ThemePreference } from "@/providers/ThemeProvider";
import { Redirect } from "expo-router";
import { View } from "react-native";

// Écran de développement : vitrine de la typographie (voir docs/design-system/typography.md).
// Absent de la navigation ; ouvrir via studysen://typography-showcase en développement.
export default function TypographyShowcaseRoute() {
    if (!__DEV__) return <Redirect href="/" />;
    return <TypographyShowcase />;
}

const VARIANTS = Object.keys(typography.variants) as TypographyVariant[];

const WEIGHTS = [
    { label: "Regular 400", className: "font-normal" },
    { label: "Medium 500", className: "font-medium" },
    { label: "SemiBold 600", className: "font-semibold" },
    { label: "Bold 700", className: "font-bold" },
    { label: "ExtraBold 800", className: "font-extrabold" }
] as const;

const TONES: TextTone[] = ["default", "muted", "primary", "destructive", "success", "warning", "info"];

// Un seul bouton fait défiler les trois préférences
const THEMES: { value: ThemePreference; label: string }[] = [
    { value: "light", label: "Clair" },
    { value: "dark", label: "Sombre" },
    { value: "system", label: "Auto" }
];

function nextTheme(current: ThemePreference): ThemePreference {
    const index = THEMES.findIndex((theme) => theme.value === current);
    return THEMES[(index + 1) % THEMES.length].value;
}

const LONG_TEXT =
    "Le cours de Mathématiques appliquées est déplacé en salle B204 à cause des travaux du bâtiment principal ; pensez à consulter le planning avant de vous déplacer.";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <View className="gap-3 border-b border-border py-6">
            <Text variant="subtitle">{title}</Text>
            {children}
        </View>
    );
}

function TypographyShowcase() {
    const { preference, setTheme } = useTheme();
    const currentThemeLabel = THEMES.find((theme) => theme.value === preference)?.label;

    return (
        <Page scrollable>
            <PageHeader title="Typographie" returnTo="Retour" />
            <View className="px-4 pb-12">
                <Section title="Thème">
                    <Button
                        variant="outline"
                        size="lg"
                        onPress={() => setTheme(nextTheme(preference))}
                        accessibilityLabel={`Changer de thème, actuel : ${currentThemeLabel}`}
                    >
                        <Text>{currentThemeLabel}</Text>
                    </Button>
                </Section>

                <Section title="Échelle">
                    {VARIANTS.map((name) => {
                        const v = typography.variants[name];
                        return (
                            <View key={name}>
                                <Text variant={name} numberOfLines={1}>
                                    {name}
                                </Text>
                                <Text variant="caption" tone="muted">
                                    {`${v.fontSize}/${v.lineHeight} · ${typography.fontWeight[v.fontWeight]}`}
                                </Text>
                            </View>
                        );
                    })}
                </Section>

                <Section title="Graisses">
                    {WEIGHTS.map((weight) => (
                        <Text key={weight.label} variant="body" className={weight.className}>
                            {`Mona Sans ${weight.label}`}
                        </Text>
                    ))}
                </Section>

                <Section title="Tons">
                    {TONES.map((tone) => (
                        <Text key={tone} variant="bodyMedium" tone={tone}>
                            {tone}
                        </Text>
                    ))}
                </Section>

                <Section title="Texte long">
                    <Text variant="body">{LONG_TEXT}</Text>
                    <Text variant="body" numberOfLines={1}>
                        {LONG_TEXT}
                    </Text>
                </Section>

                <Section title="Français et notes">
                    <Text variant="body">
                        Élève · Œuvre · « Très bien » · ça, où, déjà, Noël — à bientôt !
                    </Text>
                    <Text variant="title">15,5/20 · 18,75 · 2025–2026</Text>
                    <Text variant="bodySmall" tone="muted">
                        Moyenne 14,82 · coef. 3
                    </Text>
                </Section>

                <Section title="Boutons et badges">
                    <View className="flex-row flex-wrap gap-2">
                        <Button size="lg">
                            <Text>Valider</Text>
                        </Button>
                        <Button variant="outline" size="lg">
                            <Text>Annuler</Text>
                        </Button>
                    </View>
                    <View className="flex-row flex-wrap gap-2">
                        <Badge>
                            <Text>Nouveau</Text>
                        </Badge>
                        <Badge variant="secondary">
                            <Text>TD</Text>
                        </Badge>
                        <Badge variant="outline">
                            <Text>Examen</Text>
                        </Badge>
                    </View>
                </Section>

                <Section title="Grande taille (aperçu 200 %)">
                    {(["body", "title"] as const).map((name) => {
                        const v = typography.variants[name];
                        return (
                            <Text
                                key={name}
                                variant={name}
                                style={{ fontSize: v.fontSize * 2, lineHeight: v.lineHeight * 2 }}
                            >
                                Mathématiques appliquées
                            </Text>
                        );
                    })}
                </Section>
            </View>
        </Page>
    );
}
