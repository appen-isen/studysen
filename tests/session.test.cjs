const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

// Execute the actual TypeScript methods with only platform/network boundaries replaced.
function load(file, imports = {}, globals = {}) {
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022
        }
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, {
        exports,
        require: (id) => {
            if (id in imports) return imports[id];
            throw new Error(`Unexpected import: ${id}`);
        },
        console,
        URLSearchParams,
        URL,
        AbortController,
        Event,
        setTimeout,
        clearTimeout,
        ...globals
    });
    return exports;
}

function setup(os = "web", invoke, extraGlobals = {}) {
    const requests = [];
    const globals = {
        ...(invoke ? { window: { __TAURI__: { core: { invoke } } } } : {}),
        ...extraGlobals
    };
    const desktop = load("utils/desktop.ts", {}, globals);
    const utils = load("webAurion/utils/AurionUtils.ts", {
        cheerio: require("cheerio")
    });
    let status = 200;
    let html = '<li class="ui-widget-header"><h3>Test User</h3></li>';
    const { Session } = load(
        "webAurion/api/Session.ts",
        {
            "./PlanningApi": {},
            "./NotesApi": {},
            "../utils/AurionUtils": utils,
            "react-native": { Platform: { OS: os } },
            "@/utils/desktop": desktop,
            "expo/fetch": {
                fetch: async (url, init) => {
                    requests.push({ url, init });
                    return { status, ok: status < 400, text: async () => html };
                }
            }
        },
        globals
    );
    return {
        session: new Session(),
        requests,
        setHTML: (value) => {
            html = value;
        },
        setStatus: (value) => {
            status = value;
        },
        desktop
    };
}

test("reload accepts a verified Aurion page, not the login form", async () => {
    const { session, requests, setHTML } = setup();
    assert.equal(await session.restoreWebSession(), true);
    assert.equal(requests[0].init.credentials, "include");
    setHTML('<form action="/login"></form>');
    assert.equal(await session.restoreWebSession(), false);
    assert.equal(session.getUsername(), "");
});

test("browser login sends an HTTP POST with cookies, then can fetch planning", async () => {
    const { session, requests } = setup();
    assert.equal(await session.login("p_nom", "test & password"), true);
    assert.equal(session.getUsername(), "Test User");
    assert.equal(requests[0].url, "/webAurion/login");
    assert.equal(requests[0].init.method, "POST");
    assert.equal(requests[0].init.credentials, "include");
    assert.equal(
        new URLSearchParams(requests[0].init.body).get("password"),
        "test & password"
    );
    await session.sendGET("/faces/Planning.xhtml");
    assert.equal(requests[1].init.method, "GET");
});

test("native login still uses fetch", async () => {
    const { session, requests } = setup("ios");
    assert.equal(await session.login("p_nom", "test"), true);
    assert.equal(requests.length, 1);
});

test("desktop login still uses the Tauri bridge", async () => {
    const calls = [];
    const { session, requests } = setup("web", async (command, args) => {
        calls.push({ command, args });
        return '<li class="ui-widget-header"><h3>Desktop User</h3></li>';
    });
    assert.equal(await session.login("p_nom", "test"), true);
    await session.sendGET("/faces/Planning.xhtml");
    assert.equal(requests.length, 0);
    assert.deepEqual(
        calls.map((c) => c.command),
        ["send_post", "send_get"]
    );
});

test("Tauri failures reach the login caller", async () => {
    const { session } = setup("web", async () => {
        throw new Error("Bridge request failed");
    });
    await assert.rejects(
        session.login("p_nom", "test"),
        /Bridge request failed/
    );
});

test("invalid credentials return false", async () => {
    for (const text of [
        "Login or password invalid",
        "Login ou mot de passe invalide"
    ]) {
        const { session, setHTML } = setup();
        setHTML(text);
        assert.equal(await session.login("p_nom", "test"), false);
    }
});

test("a login page without an authenticated user is not accepted", async () => {
    const { session, setHTML } = setup();
    setHTML('<form><input name="username"></form>');
    await assert.rejects(session.login("p_nom", "test"), /WebAurion/);
});

test("demo session restores without a network request", async () => {
    const { session, requests } = setup("web", undefined, {
        window: { sessionStorage: { getItem: () => "demo" } }
    });
    assert.equal(await session.restoreWebSession(), true);
    assert.equal(session.isDemo(), true);
    assert.equal(requests.length, 0);
});

test("expired sessions notify the web app and reject before parsing protected data", async () => {
    for (const status of [200, 401, 403]) {
        const events = [];
        const { session, setHTML, setStatus } = setup("web", undefined, {
            window: { dispatchEvent: (event) => events.push(event.type) }
        });
        await session.login("p_nom", "test");
        setStatus(status);
        setHTML('<input type="password" name="password">');
        await assert.rejects(
            session.sendGET("/faces/Planning.xhtml"),
            /session WebAurion a expiré/
        );
        assert.deepEqual(events, ["studysen:session-expired"]);
    }
});

test("JSF operations are serialized and a failed operation does not block the next", async () => {
    const { session } = setup();
    let release;
    const held = new Promise((resolve) => {
        release = resolve;
    });
    const order = [];
    const first = session.runExclusive(async () => {
        order.push("first-start");
        await held;
        order.push("first-end");
    });
    const second = session.runExclusive(async () => {
        order.push("second");
        throw new Error("test failure");
    });
    const rejected = assert.rejects(second, /test failure/);
    const third = session.runExclusive(async () => {
        order.push("third");
        return 3;
    });
    await Promise.resolve();
    assert.deepEqual(order, ["first-start"]);
    release();
    await first;
    await rejected;
    assert.equal(await third, 3);
    assert.deepEqual(order, ["first-start", "first-end", "second", "third"]);
});

test("an anonymous portal page also expires the session", async () => {
    const events = [];
    const { session, setHTML } = setup("web", undefined, {
        window: { dispatchEvent: (e) => events.push(e.type) }
    });
    await session.login("p_nom", "test");
    setHTML("<html><body><a>Se connecter</a></body></html>");
    await assert.rejects(
        session.sendGET("/faces/Planning.xhtml"),
        /session WebAurion a expiré/
    );
    assert.deepEqual(events, ["studysen:session-expired"]);
});
