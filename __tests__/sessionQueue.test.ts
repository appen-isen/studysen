import { Session } from "@/webAurion/api/Session";

jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));

describe("WebAurion navigation queue", () => {
    it("runs navigations one after the other, even after a failure", async () => {
        const session = new Session();
        const events: string[] = [];
        const step =
            (name: string, fail = false) =>
            async () => {
                events.push(`${name}:start`);
                await new Promise((resolve) => setTimeout(resolve, 5));
                events.push(`${name}:end`);
                if (fail) throw new Error(name);
                return name;
            };

        const planning = session.exclusive(step("planning", true));
        const absences = session.exclusive(step("absences"));

        await expect(planning).rejects.toThrow("planning");
        await expect(absences).resolves.toBe("absences");
        expect(events).toEqual([
            "planning:start",
            "planning:end",
            "absences:start",
            "absences:end"
        ]);
    });

    it("lets the user's requests go ahead of the background sync", async () => {
        const session = new Session();
        const order: string[] = [];
        const step = (name: string) => async () => {
            order.push(name);
            await new Promise((resolve) => setTimeout(resolve, 5));
        };

        const running = session.exclusive(step("planning"));
        const notes = session.exclusive(step("notes"));
        const profile = session.exclusive(step("profil"));
        const form = session.exclusive(step("formulaire"), { urgent: true });
        await Promise.all([running, notes, profile, form]);

        // La navigation en cours se termine, puis la demande urgente passe
        expect(order).toEqual(["planning", "formulaire", "notes", "profil"]);
    });
});

describe("absences page shortcut", () => {
    const menu = (label: string, id: string) =>
        `<li class="ui-menuitem"><a class="ui-menuitem-link" href="#" onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar':'form:sidebar','form:sidebar_menuid':'${id}'}).submit('form');return false;"><span class="ui-menuitem-text">${label}</span></a></li>`;
    const sidebar = `<div id="form:sidebar">${menu("My absences", "1_3")}${menu("My unavailability", "1_8")}</div>`;
    const planning = `<html><body><form id="form" action="/webAurion/faces/Planning.xhtml">${sidebar}<input type="hidden" name="javax.faces.ViewState" value="p:1"></form></body></html>`;

    it("reads absences then unavailability in 3 round trips", async () => {
        const { fetch } = jest.requireMock("expo/fetch") as {
            fetch: jest.Mock;
        };
        const { ABSENCES_PAGE, UNAVAILABILITY_READ_PAGE } = jest.requireActual(
            "@/webAurion/__fixtures__/aurionAbsences"
        );
        const absencesWithMenu = ABSENCES_PAGE.replace(
            "</form>",
            `${sidebar}</form>`
        );
        const calls: string[] = [];
        fetch.mockImplementation(
            async (url: string, init: { method: string; body?: string }) => {
                const path = url
                    .replace(/^https:\/\/[^/]+\/webAurion/, "")
                    .replace(/\?.*$/, "");
                calls.push(`${init.method} ${path}`);
                const body =
                    init.method === "GET"
                        ? planning
                        : path === "/faces/Planning.xhtml"
                          ? absencesWithMenu
                          : UNAVAILABILITY_READ_PAGE;
                return {
                    status: 200,
                    ok: true,
                    headers: { get: () => null },
                    text: async () => body
                };
            }
        );

        const session = new Session();
        const { report, unavailabilities } =
            await session.fetchAbsencesOverview();

        expect(report.absences).toHaveLength(3);
        expect(unavailabilities?.map((item) => item.start)).toEqual([
            "18/09/2026 08:00"
        ]);
        expect(calls).toEqual([
            "GET /faces/Planning.xhtml",
            "POST /faces/Planning.xhtml",
            "POST /faces/MesAbsences.xhtml"
        ]);
    });
});
