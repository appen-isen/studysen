import { View } from "react-native";
import { Text } from "@/components/ui/text";

// Libellé de champ : étoile rouge si WebAurion l'exige, aide en dessous si utile
export function FieldLabel({
    label,
    required,
    hint,
    nativeID
}: {
    label: string;
    required: boolean;
    hint?: string;
    nativeID?: string;
}) {
    return (
        <View className="gap-0.5">
            <Text
                variant="label"
                nativeID={nativeID}
                accessibilityLabel={required ? `${label}, obligatoire` : label}
            >
                {label}
                {required ? (
                    <Text variant="label" tone="destructive">
                        {" *"}
                    </Text>
                ) : (
                    <Text variant="label" tone="muted">
                        {" (facultatif)"}
                    </Text>
                )}
            </Text>
            {!!hint && (
                <Text variant="bodySmall" tone="muted">
                    {hint}
                </Text>
            )}
        </View>
    );
}
