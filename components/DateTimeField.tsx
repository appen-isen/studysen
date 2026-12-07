import { Platform, Pressable, View } from "react-native";
import DateTimePicker, {
    DateTimePickerAndroid
} from "@react-native-community/datetimepicker";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";

type DateTimeFieldProps = {
    label: string;
    // Champ exigé par WebAurion : étoile rouge après le libellé
    required?: boolean;
    value: Date;
    onChange: (date: Date) => void;
    minimumDate?: Date;
    // « date » : jour seulement (période de stage...), sans l'heure
    mode?: "datetime" | "date";
};

// Court pour tenir dans une demi-ligne : « ven. 3 déc. » (année si autre que l'actuelle)
const dateLabel = (date: Date) =>
    date.toLocaleDateString("fr-FR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(date.getFullYear() !== new Date().getFullYear()
            ? { year: "numeric" }
            : {})
    });
const timeLabel = (date: Date) =>
    date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

// Une ligne : libellé à gauche, date et heure à droite.
// Sélecteurs natifs : compacts sur iOS, boîtes de dialogue sur Android.
export function DateTimeField({
    label,
    required = false,
    value,
    onChange,
    minimumDate,
    mode = "datetime"
}: DateTimeFieldProps) {
    const withTime = mode === "datetime";
    const { resolvedTheme } = useTheme();
    const title = (
        <Text
            variant="label"
            accessibilityLabel={required ? `${label}, obligatoire` : label}
        >
            {label}
            {required && (
                <Text variant="label" tone="destructive">
                    {" *"}
                </Text>
            )}
        </Text>
    );

    if (Platform.OS === "ios") {
        return (
            <View className="min-h-12 flex-row items-center gap-2">
                <View className="flex-1">{title}</View>
                <DateTimePicker
                    value={value}
                    mode="date"
                    display="compact"
                    locale="fr-FR"
                    minimumDate={minimumDate}
                    themeVariant={resolvedTheme}
                    accessibilityLabel={`${label}, date`}
                    onValueChange={(_, date) => onChange(date)}
                />
                {withTime && (
                    <DateTimePicker
                        value={value}
                        mode="time"
                        display="compact"
                        locale="fr-FR"
                        minuteInterval={5}
                        themeVariant={resolvedTheme}
                        accessibilityLabel={`${label}, heure`}
                        onValueChange={(_, date) => onChange(date)}
                    />
                )}
            </View>
        );
    }

    // Android : une boîte de dialogue pour la date, une autre pour l'heure
    const open = (mode: "date" | "time") =>
        DateTimePickerAndroid.open({
            value,
            mode,
            is24Hour: true,
            minimumDate: mode === "date" ? minimumDate : undefined,
            onValueChange: (_, date) => onChange(date)
        });

    const chip =
        "border-input bg-background min-h-12 justify-center rounded-lg border px-3 active:opacity-70";
    return (
        <View className="flex-row items-center gap-2">
            <View className="flex-1">{title}</View>
            <View className="flex-row gap-2">
                <Pressable
                    className={chip}
                    onPress={() => open("date")}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}, date : ${dateLabel(value)}`}
                >
                    <Text>{dateLabel(value)}</Text>
                </Pressable>
                {withTime && (
                    <Pressable
                        className={chip}
                        onPress={() => open("time")}
                        accessibilityRole="button"
                        accessibilityLabel={`${label}, heure : ${timeLabel(value)}`}
                    >
                        <Text>{timeLabel(value)}</Text>
                    </Pressable>
                )}
            </View>
        </View>
    );
}
