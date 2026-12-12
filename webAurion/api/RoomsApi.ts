import type { RoomBooking, RoomOccupancy } from "@/utils/freeRooms";
import {
    getFormAction,
    getJSFFormParams,
    getPlanningCalendarId,
    getSidebarMenuId,
    getSidebarMenuItems,
    getViewState,
    SIDEBAR_SUBMENUS
} from "../utils/AurionUtils";
import {
    AurionRoom,
    getHiddenFieldValue,
    getRoomTableInfo,
    getShowPlanningButtonName,
    isoWeekLabel,
    parseRoomBookings,
    parseRoomList,
    parseRoomListPartial,
    RoomCampus
} from "../utils/RoomUtils";
import Session from "./Session";

const PLANNING_URL = "/faces/Planning.xhtml";
const DEFAULT_PLANNING_WIDGET_ID = "j_idt118";
// Rubrique "Brest" de "Plannings des salles" (découpée par étage)
const BREST_SUBMENU = "3995836";
const DEFAULT_SHOW_BUTTON = "j_idt239";

// Occupation des salles d'un campus, d'après "Plannings des salles" de WebAurion :
// on sélectionne toutes les salles du campus puis on lit leur planning du jour.
class RoomsApi {
    private session: Session;
    constructor(session: Session) {
        this.session = session;
    }

    public fetchOccupancy(
        campus: RoomCampus,
        day: Date
    ): Promise<RoomOccupancy> {
        return this.session.exclusive(() => this.load(campus, day), {
            urgent: true
        });
    }

    private async load(campus: RoomCampus, day: Date): Promise<RoomOccupancy> {
        if (campus !== "Brest") {
            return this.loadMenu(
                [SIDEBAR_SUBMENUS.rooms],
                { label: campus },
                day
            );
        }

        // Brest est découpé par étage : un planning par étage, regroupés ensuite
        const floors = await this.findBrestFloors();
        if (floors.length === 0) throw new Error("Brest floors not found");
        const rooms = new Set<string>();
        const bookings: RoomBooking[] = [];
        for (const menuId of floors) {
            const floor = await this.loadMenu(
                [SIDEBAR_SUBMENUS.rooms, BREST_SUBMENU],
                { menuId },
                day
            );
            floor.rooms.forEach((room) => rooms.add(room));
            bookings.push(...floor.bookings);
        }
        return { rooms: [...rooms], bookings };
    }

    // Ouvre les rubriques de la barre latérale et renvoie la dernière réponse
    private async openSidebar(
        submenus: string[]
    ): Promise<{ viewState: string; sidebar: string }> {
        const entry = await this.session.sendGET<string>(PLANNING_URL);
        const viewState = getViewState(entry);
        if (!viewState) throw new Error("Viewstate not found (rooms)");
        let sidebar = "";
        for (const submenu of submenus) {
            sidebar = await this.session.sendSidebarRequest(submenu, viewState);
        }
        return { viewState, sidebar };
    }

    // Étages de Brest (entrées "3_1_0", "3_1_1"... de la rubrique Brest)
    private async findBrestFloors(): Promise<string[]> {
        const { sidebar } = await this.openSidebar([
            SIDEBAR_SUBMENUS.rooms,
            BREST_SUBMENU
        ]);
        return getSidebarMenuItems(sidebar)
            .map((item) => item.id)
            .filter((id) => /^\d+_\d+_\d+$/.test(id));
    }

    // Occupation des salles d'une entrée du menu (campus ou étage)
    private async loadMenu(
        submenus: string[],
        target: { label?: string; menuId?: string },
        day: Date
    ): Promise<RoomOccupancy> {
        const { viewState: entryState, sidebar } =
            await this.openSidebar(submenus);
        const menuId =
            target.menuId ??
            (target.label ? getSidebarMenuId(sidebar, target.label) : null);
        if (!menuId) throw new Error(`Room menu not found: ${target.label}`);

        // Page de choix des salles
        const listPage = await this.session.sendSidebarSubmenuPage(
            menuId,
            entryState
        );
        const listState = getViewState(listPage);
        const listAction = getFormAction(listPage);
        if (!listState || !listAction) {
            throw new Error("Room list page not found");
        }

        const rooms = await this.loadAllRooms(listPage, listAction, listState);
        if (rooms.length === 0) throw new Error("No room found");

        // "Voir planning" avec toutes les salles sélectionnées
        const params = new URLSearchParams();
        params.append("form", "form");
        params.append(
            "form:idInit",
            getHiddenFieldValue(listPage, "form:idInit")
        );
        params.append("javax.faces.ViewState", listState);
        const { tableId } = getRoomTableInfo(listPage);
        params.append(
            `form:${tableId}_selection`,
            rooms.map((room) => room.id).join(",")
        );
        params.append(
            `form:${getShowPlanningButtonName(listPage)?.replace(/^form:/, "") ?? DEFAULT_SHOW_BUTTON}`,
            ""
        );
        const planningPage = await this.session.sendPOST<string>(
            listAction,
            params
        );
        const planningState = getViewState(planningPage);
        if (!planningState) throw new Error("Rooms planning not found");
        const widgetId =
            getPlanningCalendarId(planningPage) || DEFAULT_PLANNING_WIDGET_ID;

        // Planning de la journée
        const start = new Date(day);
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);

        const schedule = getJSFFormParams(widgetId, widgetId, planningState);
        schedule.append(`form:${widgetId}_start`, String(start.getTime()));
        schedule.append(`form:${widgetId}_end`, String(end.getTime()));
        schedule.append(
            "form:idInit",
            getHiddenFieldValue(planningPage, "form:idInit")
        );
        schedule.append(`form:${widgetId}_view`, "agendaWeek");
        schedule.append("form:week", isoWeekLabel(start));
        schedule.append(
            "form:offsetFuseauNavigateur",
            String(start.getTimezoneOffset() * 60000)
        );
        const response = await this.session.sendPOST<string>(
            PLANNING_URL,
            schedule
        );

        const names = rooms.map((room) => room.name);
        return {
            rooms: names,
            bookings: parseRoomBookings(response, names)
        };
    }

    // Le tableau n'affiche que 20 salles par page : on demande toutes les lignes d'un coup
    private async loadAllRooms(
        listPage: string,
        listAction: string,
        viewState: string
    ): Promise<AurionRoom[]> {
        const { rooms, rowCount } = parseRoomList(listPage);
        if (rooms.length >= rowCount) return rooms;

        try {
            const { tableId } = getRoomTableInfo(listPage);
            const params = getJSFFormParams(tableId, tableId, viewState);
            params.append(`form:${tableId}_pagination`, "true");
            params.append(`form:${tableId}_first`, "0");
            params.append(`form:${tableId}_rows`, String(rowCount));
            params.append(`form:${tableId}_encodeFeature`, "true");
            const response = await this.session.sendPOST<string>(
                listAction,
                params
            );
            const all = parseRoomListPartial(response);
            if (all.length > rooms.length) return all;
        } catch (error) {
            console.warn("Pagination des salles impossible :", error);
        }
        // Repli : seulement la première page
        return rooms;
    }
}

export default RoomsApi;
