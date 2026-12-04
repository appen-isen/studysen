import * as React from "react";
import { requestWidgetUpdate } from "react-native-android-widget";
import { WidgetPlanningSnapshot } from "@/utils/widgetSync";
import { DAY_WIDGET_NAME, PlanningDayWidget } from "./PlanningDayWidget";
import {
    NEXT_COURSE_WIDGET_NAME,
    PlanningNextCourseWidget
} from "./PlanningNextCourseWidget";
import { getWidgetTheme } from "./theme";

// Demande le re-rendu des deux widgets Android à partir d'un snapshot déjà
// calculé. `widgetNotFound` est un no-op volontaire : ne pas ajouter le
// widget sur l'écran d'accueil est un cas normal, pas une erreur.
export async function requestAndroidWidgetsUpdate(
    snapshot: WidgetPlanningSnapshot
): Promise<void> {
    await Promise.all([
        requestWidgetUpdate({
            widgetName: DAY_WIDGET_NAME,
            renderWidget: () => (
                <PlanningDayWidget
                    snapshot={snapshot}
                    theme={getWidgetTheme()}
                />
            )
        }),
        requestWidgetUpdate({
            widgetName: NEXT_COURSE_WIDGET_NAME,
            renderWidget: () => (
                <PlanningNextCourseWidget
                    snapshot={snapshot}
                    theme={getWidgetTheme()}
                />
            )
        })
    ]);
}
