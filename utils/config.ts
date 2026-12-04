// Ce fichier contient la configuration de l'application
// export const API_BASE_URL = __DEV__
//     ? "http://10.0.2.2:3000/v1"
//     : "https://studysen.fr/v1";

import { Platform } from "react-native";
import { isTauri } from "./desktop";

export const API_BASE_URL =
    Platform.OS === "web" && !isTauri() ? "/_api" : "https://studysen.fr/v1";
export const CLUBS_BASE_URL =
    Platform.OS === "web" && !isTauri() ? "/_clubs" : API_BASE_URL;
