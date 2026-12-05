import {
    TextInput,
    StyleSheet,
    TextInputProps,
    View,
    TouchableOpacity,
    Keyboard
} from "react-native";
import { useEffect, useMemo, useState } from "react";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { useTheme } from "@/providers/ThemeProvider";
import { dimensions, radius, textStyle } from "@/constants/tokens";

export type InputProps = {
    icon?: keyof typeof MaterialIcons.glyphMap;
    password?: boolean;
    autoComplete?: string;
    textInputStyle?: object;
    containerStyle?: object;
};

export function Input(props: TextInputProps & InputProps) {
    const [textVisible, setTextVisible] = useState(
        props.password === undefined
    );
    const { icon, password, autoComplete, textInputStyle, containerStyle } =
        props;
    const colors = useColors();
    // Bordure du champ : token "input" (contraste 3:1 avec le fond)
    const { colors: semantic } = useTheme();
    const inputStyles = useMemo(
        () => createInputStyles(colors, semantic.input),
        [colors, semantic.input]
    );

    useEffect(() => {
        const keyboardHideListener = Keyboard.addListener(
            "keyboardDidHide",
            () => {
                Keyboard.dismiss();
            }
        );

        return () => {
            keyboardHideListener.remove();
        };
    }, []);

    return (
        <View style={[inputStyles.container, containerStyle]}>
            {/* On affiche l'icone si c'est un Input avec icone */}
            {icon && (
                <MaterialIcons name={icon} size={20} style={inputStyles.icon} />
            )}
            {/* Composant Input */}
            <TextInput
                {...props}
                secureTextEntry={password && !textVisible}
                placeholder={props.placeholder}
                placeholderTextColor={colors.gray}
                style={[inputStyles.input, textInputStyle]}
                autoComplete={autoComplete}
            />
            {/* Le bouton pour cacher/afficher le mot de passe */}
            {password && (
                <TouchableOpacity
                    onPress={() => setTextVisible(!textVisible)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={
                        textVisible
                            ? "Masquer le mot de passe"
                            : "Afficher le mot de passe"
                    }
                >
                    <MaterialIcons
                        style={inputStyles.icon}
                        name={textVisible ? "visibility" : "visibility-off"}
                        size={20}
                    />
                </TouchableOpacity>
            )}
        </View>
    );
}

const createInputStyles = (colors: ColorPalette, inputBorder: string) =>
    StyleSheet.create({
        //
        // Container : même rendu que l'Input "lg" de la refonte (48 pt)
        //
        container: {
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            minHeight: dimensions.controlHeight.md + 4,
            backgroundColor: colors.background,
            borderWidth: dimensions.borderWidth.thin,
            borderColor: inputBorder,
            borderRadius: radius.lg,
            paddingHorizontal: 16,
            gap: 12,
            width: "100%"
        },
        //
        // Input (16 pt minimum : pas de zoom iOS, lisible)
        //
        input: {
            flex: 1,
            ...textStyle("body"),
            fontSize: 16,
            lineHeight: undefined,
            paddingVertical: 12,
            color: colors.foreground,
            backgroundColor: "transparent"
        },
        //
        // Icon
        //
        icon: {
            color: colors.muted
        }
    });
