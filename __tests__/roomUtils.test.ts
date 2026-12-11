import {
    isoWeekLabel,
    normalizeRoomName,
    parseRoomBookings,
    parseRoomList
} from "@/webAurion/utils/RoomUtils";

const LIST_HTML = `<table><tbody>
<tr data-ri="0" data-rk="7110253"><td class="ui-selection-column"></td><td class="TexAlLeft"><span class="preformatted ">A1_42 ISEN</span></td><td><span class="preformatted ">22</span></td></tr>
<tr data-ri="1" data-rk="7110203"><td class="ui-selection-column"></td><td class="TexAlLeft"><span class="preformatted ">A1_44  ISEN</span></td><td></td></tr>
</tbody></table><script>PrimeFaces.cw("DataTable","w",{id:"form:j_idt181",paginator:{rowCount:65}});</script>`;

const event = (title: string, start: string, end: string) =>
    `{"id":"x","title":"${title}","start":"${start}","end":"${end}","allDay":false,"className":"COURS"}`;

const SCHEDULE = `<partial-response><changes><update id="form:j_idt118"><![CDATA[{"events":[${[
    event(
        "08h00 - 10h00 - COURS - Physique - Physique S3 - Walid ASKRI - A1_44 ISEN",
        "2026-12-07T08:00:00+0100",
        "2026-12-07T10:00:00+0100"
    ),
    event(
        "14h00 - 16h00 - COURS - Eco - Intro S1 - Olivier SAQUET \\/ Autre - Salle 100 - Amphi 1 - CAEN",
        "2026-12-07T14:00:00+0100",
        "2026-12-07T16:00:00+0100"
    ),
    event(
        "10h00 - 11h00 - COURS - X - Y - Z - Salle inconnue",
        "2026-12-07T10:00:00+0100",
        "2026-12-07T11:00:00+0100"
    )
].join(",")}]}]]></update></changes></partial-response>`;

describe("RoomUtils", () => {
    it("lit la liste des salles et le nombre total", () => {
        const list = parseRoomList(LIST_HTML);
        expect(list.rowCount).toBe(65);
        expect(list.rooms).toEqual([
            { id: "7110253", name: "A1_42 ISEN" },
            { id: "7110203", name: "A1_44 ISEN" }
        ]);
    });

    it("associe les cours à leur salle, même avec ' - ' dans le nom", () => {
        const bookings = parseRoomBookings(SCHEDULE, [
            "A1_44 ISEN",
            "Salle 100 - Amphi 1 - CAEN"
        ]);
        expect(bookings.map((b) => b.room)).toEqual([
            "A1_44 ISEN",
            "Salle 100 - Amphi 1 - CAEN"
        ]);
    });

    it("normalise les noms et calcule la semaine ISO", () => {
        expect(normalizeRoomName(" A1_44  ISEN ")).toBe("a1_44 isen");
        expect(isoWeekLabel(new Date(2026, 11, 7))).toBe("50-2026");
    });
});
