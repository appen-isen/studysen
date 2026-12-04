const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
function load(file, imports) {
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022
        }
    }).outputText;
    vm.runInNewContext(code, {
        exports,
        require: (id) => {
            if (id in imports) return imports[id];
            throw Error("Unexpected import: " + id);
        },
        URL,
        URLSearchParams,
        AbortController,
        setTimeout,
        clearTimeout
    });
    return exports;
}
const utils = load("webAurion/utils/AurionUtils.ts", {
    cheerio: require("cheerio")
});
const portal =
    '<input name="javax.faces.ViewState" value="first"><li class="ui-menu-parent submenu_12 null"><a><span class="ui-menuitem-text">Mon compte</span></a></li>';
const sidebar = `<partial-response><changes><update id="form:sidebar"><![CDATA[<a onclick="PrimeFaces.addSubmitParam('form',{'form:sidebar_menuid':'2_0'}).submit('form')"><span class="ui-menuitem-text">Mes informations</span></a>]]></update><update id="j_id1:javax.faces.ViewState:0"><![CDATA[second]]></update></changes></partial-response>`;
const profile =
    '<img src="/logo.png"><div class="composant-photo"><img id="form:tab:photo" src="/webAurion/faces/javax.faces.resource/dynamiccontent.properties?pfdrid=fixture&amp;uid=current"></div>';
const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=",
    "base64"
);

function setup({
    binaryType = "image/png",
    binaryStatus = 200,
    noPhoto = false,
    demo = false
} = {}) {
    const requests = [];
    const { Session } = load("webAurion/api/Session.ts", {
        "./PlanningApi": {},
        "./NotesApi": {},
        "../utils/AurionUtils": utils,
        "react-native": { Platform: { OS: "web" } },
        "@/utils/desktop": { isTauri: () => false },
        "expo/fetch": {
            fetch: async (url, init) => {
                requests.push({ url, init });
                if (url.includes("dynamiccontent.properties"))
                    return {
                        ok: binaryStatus === 200,
                        headers: new Headers({ "Content-Type": binaryType }),
                        arrayBuffer: async () =>
                            image.buffer.slice(
                                image.byteOffset,
                                image.byteOffset + image.byteLength
                            )
                    };
                const params = new URLSearchParams(init.body);
                let html = portal;
                if (params.has("webscolaapp.Sidebar.ID_SUBMENU")) {
                    assert.equal(
                        params.get("webscolaapp.Sidebar.ID_SUBMENU"),
                        "submenu_12"
                    );
                    html = sidebar;
                } else if (params.has("form:sidebar_menuid")) {
                    assert.equal(params.get("form:sidebar_menuid"), "2_0");
                    assert.equal(params.get("javax.faces.ViewState"), "second");
                    html = noPhoto ? "<html>Mes informations</html>" : profile;
                }
                return { ok: true, status: 200, text: async () => html };
            }
        }
    });
    const session = new Session();
    return { session, requests };
}

test("account navigation uses the actual sidebar section and updated JSF state", () => {
    assert.equal(utils.getSidebarSectionId(portal, "Mon compte"), "12");
    assert.equal(utils.getSidebarSectionId(portal, "Scolarité"), null);
    assert.equal(
        utils.getSidebarMenuId(
            utils.getJSFUpdateHtml(sidebar),
            "Mes informations"
        ),
        "2_0"
    );
    assert.equal(utils.getResponseViewState(sidebar), "second");
});

test("photo selection ignores logos, decodes HTML URLs and rejects external resources", () => {
    assert.equal(
        utils.getProfilePhotoPath(profile),
        "/webAurion/faces/javax.faces.resource/dynamiccontent.properties?pfdrid=fixture&uid=current"
    );
    assert.equal(utils.getProfilePhotoPath('<img src="/logo.png">'), null);
    for (const uri of [
        "https://other.example/photo",
        "//other.example/photo",
        "data:image/png;base64,AA==",
        "/outside/photo"
    ]) {
        assert.equal(
            utils.getProfilePhotoPath(`<img id="form:photo" src="${uri}">`),
            null
        );
    }
});

test("own photo is fetched with session cookies before releasing JSF context, then cached in memory", async () => {
    const { session, requests } = setup();
    const result = await session.getProfilePhoto();
    assert.equal(result, "data:image/png;base64," + image.toString("base64"));
    assert.equal(requests.length, 4);
    assert.equal(requests[3].init.credentials, "include");
    assert.equal(requests[3].init.redirect, "error");
    assert.equal(await session.getProfilePhoto(), result);
    assert.equal(requests.length, 4);
});

test("missing photos and HTML responses keep the initials fallback", async () => {
    assert.equal(
        await setup({ noPhoto: true }).session.getProfilePhoto(),
        null
    );
    assert.equal(
        await setup({ binaryType: "text/html" }).session.getProfilePhoto(),
        null
    );
    assert.equal(
        await setup({ binaryStatus: 403 }).session.getProfilePhoto(),
        null
    );
});

test("demo mode never requests a real user photograph", async () => {
    const { session, requests } = setup();
    await session.login("demo", "demo");
    assert.equal(await session.getProfilePhoto(), null);
    assert.equal(requests.length, 0);
});
