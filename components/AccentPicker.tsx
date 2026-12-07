import { ChoicePopup, type Choice } from "@/components/ChoicePopup";
import {
    accentPalette,
    ACCENT_COLORS,
    type AccentColor
} from "@/constants/tokens";
import { useTheme } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";

const ACCENT_LABELS: Record<AccentColor, string> = {
    neutral: "Neutre",
    red: "Rouge",
    orange: "Orange",
    green: "Vert",
    teal: "Turquoise",
    blue: "Bleu",
    indigo: "Indigo",
    purple: "Violet",
    pink: "Rose"
};

export function accentLabel(accent: AccentColor): string {
    return ACCENT_LABELS[accent];
}

// Fenêtre de choix de la couleur d'accentuation (pastilles du thème affiché)
export function AccentPopup({
    visible,
    onClose
}: {
    visible: boolean;
    onClose: () => void;
}) {
    const { resolvedTheme, accentColor } = useTheme();
    const setSettings = useSettingsStore((state) => state.setSettings);
    const choices: Choice<AccentColor>[] = ACCENT_COLORS.map((accent) => ({
        value: accent,
        label: ACCENT_LABELS[accent],
        description: accent === "neutral" ? "Noir et blanc" : undefined,
        swatch: accentPalette(resolvedTheme, accent).primary
    }));
    return (
        <ChoicePopup
            visible={visible}
            title="Couleur d'accentuation"
            choices={choices}
            value={accentColor}
            onSelect={(accent) => setSettings("accentColor", accent)}
            onClose={onClose}
        />
    );
}
