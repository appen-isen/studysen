import * as React from "react";
import { WidgetTaskHandlerProps } from "react-native-android-widget";
import { loadStateFromStorage } from "@/stores/storage";
import { buildWidgetSnapshot, EMPTY_WIDGET_SNAPSHOT } from "@/utils/widgetSync";
import { PlanningEvent } from "@/webAurion/utils/types";
import { DAY_WIDGET_NAME, PlanningDayWidget } from "./PlanningDayWidget";
import {
    NEXT_COURSE_WIDGET_NAME,
    PlanningNextCourseWidget
} from "./PlanningNextCourseWidget";
import { resolveWidgetTheme } from "./theme";

// Gère les widgets Android en tâche de fond JS headless (ajout, resize, refresh
// périodique). Le planning n'est pas relu depuis Zustand mais directement depuis
// AsyncStorage
export async function widgetTaskHandler(
    props: WidgetTaskHandlerProps
): Promise<void> {
    const { widgetInfo, widgetAction, renderWidget } = props;

    if (widgetAction === "WIDGET_DELETED") return;

    const planning: PlanningEvent[] =
        (await loadStateFromStorage("planning")) ?? [];
    const snapshot =
        planning.length > 0
            ? buildWidgetSnapshot(planning)
            : EMPTY_WIDGET_SNAPSHOT;

    const theme = await resolveWidgetTheme();

    switch (widgetInfo.widgetName) {
        case DAY_WIDGET_NAME:
            renderWidget(
                <PlanningDayWidget snapshot={snapshot} theme={theme} />
            );
            break;
        case NEXT_COURSE_WIDGET_NAME:
            renderWidget(
                <PlanningNextCourseWidget snapshot={snapshot} theme={theme} />
            );
            break;
    }
}
