import { useState } from "react";
import { Pressable } from "react-native";
import { ChoicePopup, type Choice } from "@/components/ChoicePopup";
import { AppIcon } from "@/components/icons";
import { useTheme, type ThemePreference } from "@/providers/ThemeProvider";

export const THEME_CHOICES: Choice<ThemePreference>[] = [
    { value: "light", label: "Clair", icon: "light" },
    { value: "dark", label: "Sombre", icon: "dark" },
    {
        value: "system",
        label: "Automatique",
        description: "Suit le téléphone",
        icon: "theme"
    }
];

export function themeLabel(preference: ThemePreference): string {
    return (
        THEME_CHOICES.find((choice) => choice.value === preference)?.label ?? ""
    );
}

// Fenêtre de choix du thème (clair, sombre, automatique)
export function ThemePopup({
    visible,
    onClose
}: {
    visible: boolean;
    onClose: () => void;
}) {
    const { preference, setTheme } = useTheme();
    return (
        <ChoicePopup
            visible={visible}
            title="Thème"
            choices={THEME_CHOICES}
            value={preference}
            onSelect={setTheme}
            onClose={onClose}
        />
    );
}

// Bouton rond qui montre le thème choisi et ouvre la fenêtre de choix
export function ThemeButton() {
    const { colors, preference } = useTheme();
    const [open, setOpen] = useState(false);
    const icon =
        THEME_CHOICES.find((choice) => choice.value === preference)?.icon ??
        "theme";
    return (
        <>
            <Pressable
                onPress={() => setOpen(true)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Thème : ${themeLabel(preference)}. Changer de thème`}
                className="size-11 items-center justify-center rounded-full border active:opacity-70"
                style={{ borderColor: colors.border }}
            >
                <AppIcon name={icon} size={20} />
            </Pressable>
            <ThemePopup visible={open} onClose={() => setOpen(false)} />
        </>
    );
}
