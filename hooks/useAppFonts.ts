import { monaSansFamily } from "@/constants/fonts";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFonts } from "expo-font";
import { useEffect, useRef, useState } from "react";

// Au-delà de ce délai, l'application démarre avec la police système plutôt que de rester bloquée
export const FONT_LOAD_TIMEOUT_MS = 3000;

// Charge une seule fois les polices embarquées (aucun téléchargement : fonctionne hors ligne).
// Retourne true quand l'interface peut s'afficher : polices chargées, en échec ou délai dépassé.
export function useAppFonts(): boolean {
    const [iconsLoaded, iconsError] = useFonts(FontAwesome.font);
    const [textLoaded, textError] = useFonts([monaSansFamily]);
    const [timedOut, setTimedOut] = useState(false);
    const startedAt = useRef(Date.now());

    const settled =
        (iconsLoaded || iconsError !== null) && (textLoaded || textError !== null);
    const ready = settled || timedOut;

    useEffect(() => {
        if (settled) return;
        const timer = setTimeout(() => setTimedOut(true), FONT_LOAD_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [settled]);

    useEffect(() => {
        const error = iconsError ?? textError;
        if (error) {
            // Repli : le texte s'affiche avec la police système
            console.warn("Font loading failed, using system font", error);
        }
    }, [iconsError, textError]);

    useEffect(() => {
        if (ready && __DEV__) {
            console.log(
                `[fonts] ready in ${Date.now() - startedAt.current} ms` +
                    (timedOut && !settled ? " (timeout)" : "")
            );
        }
        // Mesure unique au premier passage à "prêt"
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready]);

    return ready;
}
