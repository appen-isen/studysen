import {
    TextProps,
    Text as NativeText,
    Animated,
    useAnimatedValue,
    StyleProp,
    TextStyle
} from "react-native";
import useColors from "@/hooks/useColors";
import { textStyle, typography } from "@/constants/tokens";
import { useEffect } from "react";

// Base commune : police Mona Sans et taille "body" du design system.
// Pas d'interligne imposé : les écrans existants fixent souvent leur propre fontSize.
const BASE_STYLE: TextStyle = {
    fontFamily: typography.fontFamily.sans,
    fontSize: textStyle("body").fontSize
};

// Fonction pour afficher du texte en gras
export function Bold(props: TextProps) {
    const colors = useColors();
    return (
        <Text
            {...props}
            style={[
                {
                    fontWeight: typography.fontWeight.bold,
                    color: colors.foreground
                },
                props.style
            ]}
        />
    );
}

export function Text(props: TextProps) {
    // Text qui a une couleur par défaut adaptée au thème, surchageable via props.style
    const colors = useColors();
    return (
        <NativeText
            {...props}
            style={[BASE_STYLE, { color: colors.foreground }, props.style]}
        />
    );
}

type LoadingTextProps = {
    text?: string;
    style?: StyleProp<TextStyle>;
};

// Texte de chargement dont l'opacité pulse tant que la donnée n'est pas disponible
export function LoadingText({
    text = "Chargement...",
    style
}: LoadingTextProps) {
    const colors = useColors();
    const opacity = useAnimatedValue(0.3);

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true
                }),
                Animated.timing(opacity, {
                    toValue: 0.3,
                    duration: 600,
                    useNativeDriver: true
                })
            ])
        );
        animation.start();
        // On arrête l'animation lorsque le texte n'est plus affiché
        return () => animation.stop();
    }, [opacity]);

    return (
        <Animated.Text
            style={[BASE_STYLE, { color: colors.muted }, style, { opacity }]}
        >
            {text}
        </Animated.Text>
    );
}
