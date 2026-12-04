import { Image, Text, View } from "react-native";
import { useState } from "react";
import useColors from "@/hooks/useColors";
import { getFirstLetters } from "@/utils/account";

export function ProfileAvatar({
    uri,
    name
}: {
    uri: string | null;
    name: string;
}) {
    const colors = useColors();
    const [failedUri, setFailedUri] = useState<string | null>(null);
    const frame = {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.primary
    };
    if (uri && uri !== failedUri) {
        return (
            <Image
                source={{ uri }}
                style={frame}
                resizeMode="cover"
                accessibilityLabel={`Photo de profil de ${name}`}
                onError={() => setFailedUri(uri)}
            />
        );
    }
    return (
        <View
            style={[frame, { alignItems: "center", justifyContent: "center" }]}
            accessibilityLabel={`Profil de ${name}`}
        >
            <Text
                style={{
                    color: colors.white,
                    fontWeight: "bold",
                    fontSize: 18
                }}
            >
                {getFirstLetters(name)}
            </Text>
        </View>
    );
}
