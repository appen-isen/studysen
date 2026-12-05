import useDockStore from "@/stores/dockStore";
import { useCallback, useRef } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

// Distance minimale (pt) avant de changer d'état : évite le clignotement
export const DOCK_SCROLL_THRESHOLD = 8;

type ScrollMetrics = Pick<
    NativeScrollEvent,
    "contentOffset" | "contentSize" | "layoutMeasurement"
>;

// Décide de la visibilité du dock à partir de deux positions de défilement.
// Retourne null quand rien ne doit changer.
export function dockVisibilityFor(
    previousY: number,
    { contentOffset, contentSize, layoutMeasurement }: ScrollMetrics
): boolean | null {
    const y = contentOffset.y;
    // En haut de page (ou tiré pour rafraîchir) : toujours visible
    if (y <= 0) return true;
    // En bas de la liste : visible pour pouvoir changer d'onglet
    if (y + layoutMeasurement.height >= contentSize.height - 1) return true;
    const delta = y - previousY;
    // Le contenu descend (doigt vers le haut) : on cache
    if (delta > DOCK_SCROLL_THRESHOLD) return false;
    // Le contenu remonte (doigt vers le bas) : on réaffiche
    if (delta < -DOCK_SCROLL_THRESHOLD) return true;
    return null;
}

// À brancher sur le onScroll d'un ScrollView / FlatList d'un onglet
export function useDockScroll() {
    const show = useDockStore((state) => state.show);
    const hide = useDockStore((state) => state.hide);
    const lastY = useRef(0);

    return useCallback(
        (event: NativeSyntheticEvent<NativeScrollEvent>) => {
            const visible = dockVisibilityFor(lastY.current, event.nativeEvent);
            lastY.current = event.nativeEvent.contentOffset.y;
            if (visible === true) show();
            if (visible === false) hide();
        },
        [show, hide]
    );
}
