import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { AppIcon, type AppIconName } from "@/components/icons";
import { Icon } from "@/components/ui/icon";
import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";

function Label({
    label,
    description
}: {
    label: string;
    description?: string;
}) {
    return (
        <View className="flex-1 gap-0.5">
            <Text variant="bodyMedium">{label}</Text>
            {!!description && (
                <Text variant="bodySmall" tone="muted">
                    {description}
                </Text>
            )}
        </View>
    );
}

// Libellé à gauche, interrupteur à droite, sur la même ligne
export function SwitchRow({
    label,
    description,
    checked,
    onChange
}: {
    label: string;
    description?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <View className="min-h-14 flex-row items-center justify-between gap-4 py-2">
            <Label label={label} description={description} />
            <Switch
                checked={checked}
                onCheckedChange={onChange}
                accessibilityLabel={label}
            />
        </View>
    );
}

// Libellé à gauche, valeur à droite, sans action (information seule)
export function InfoRow({
    label,
    description,
    value
}: {
    label: string;
    description?: string;
    value: string;
}) {
    return (
        <View
            accessible
            accessibilityLabel={`${label} : ${value}`}
            className="min-h-14 flex-row items-center justify-between gap-4 py-2"
        >
            <Label label={label} description={description} />
            <Text tone="muted">{value}</Text>
        </View>
    );
}

// Libellé à gauche, valeur choisie à droite : un appui ouvre le choix
export function ValueRow({
    label,
    description,
    value,
    onPress
}: {
    label: string;
    description?: string;
    value: string;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${label} : ${value}`}
            className="min-h-14 flex-row items-center justify-between gap-4 py-2 active:opacity-70"
        >
            <Label label={label} description={description} />
            <View className="flex-row items-center gap-1">
                <Text tone="muted">{value}</Text>
                <Icon
                    as={ChevronRight}
                    className="size-4 text-muted-foreground"
                />
            </View>
        </Pressable>
    );
}

// Ligne qui mène à une autre page (icône, libellé, chevron)
export function LinkRow({
    icon,
    label,
    onPress
}: {
    icon: AppIconName;
    label: string;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            className="min-h-14 flex-row items-center gap-4 py-2 active:opacity-70"
        >
            <AppIcon name={icon} size={22} />
            <View className="flex-1">
                <Text variant="bodyMedium">{label}</Text>
            </View>
            <Icon as={ChevronRight} className="size-4 text-muted-foreground" />
        </Pressable>
    );
}

// Section de la page Réglages : titre (et action éventuelle) puis lignes séparées
export function SettingsSection({
    title,
    action,
    children
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <View className="gap-1">
            <View className="min-h-11 flex-row items-center justify-between">
                <Text variant="title" accessibilityRole="header">
                    {title}
                </Text>
                {action}
            </View>
            <View className="rounded-xl border border-border px-4">
                {children}
            </View>
        </View>
    );
}
