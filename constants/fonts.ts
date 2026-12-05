import type { FontFamilyDefinition } from "expo-font";
import { typography } from "./tokens";

// Fichiers statiques Mona Sans v2.0.27 (SIL OFL 1.1, voir assets/fonts/MonaSans/OFL.txt).
// Une seule famille : fontWeight choisit le fichier (iOS, Android API 29+).
export const monaSansFontFaces = {
    [typography.fontWeight.regular]: require("@/assets/fonts/MonaSans/MonaSans-Regular.ttf"),
    [typography.fontWeight.medium]: require("@/assets/fonts/MonaSans/MonaSans-Medium.ttf"),
    [typography.fontWeight.semibold]: require("@/assets/fonts/MonaSans/MonaSans-SemiBold.ttf"),
    [typography.fontWeight.bold]: require("@/assets/fonts/MonaSans/MonaSans-Bold.ttf"),
    [typography.fontWeight.extrabold]: require("@/assets/fonts/MonaSans/MonaSans-ExtraBold.ttf")
} as const;

export const monaSansFamily: FontFamilyDefinition = {
    fontFamily: typography.fontFamily.sans,
    fontDefinitions: Object.entries(monaSansFontFaces).map(([weight, path]) => ({
        path,
        weight: Number(weight)
    }))
};
