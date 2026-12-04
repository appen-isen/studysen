const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { once } = require("node:events");
const { createWebServer } = require("../server/web.cjs");

test("production server serves deep links, assets, health, logout and rejects invalid requests", async (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "studysen-web-"));
    fs.writeFileSync(
        path.join(directory, "index.html"),
        "<html>Studysen</html>"
    );
    fs.writeFileSync(
        path.join(directory, "planning.html"),
        "<html>Planning</html>"
    );
    fs.writeFileSync(
        path.join(directory, "bundle.js"),
        'console.log("Studysen")'
    );
    const server = createWebServer({ directory, secureCookies: true });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
        await new Promise((r) => server.close(r));
        fs.rmSync(directory, { recursive: true, force: true });
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const route of ["/", "/planning", "/planning.html"]) {
        const res = await fetch(base + route);
        assert.equal(res.status, 200);
        assert.match(res.headers.get("content-type"), /text\/html/);
        assert.equal(res.headers.get("cache-control"), "no-store");
    }
    const head = await fetch(base + "/planning", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.match(
        (await fetch(base + "/bundle.js")).headers.get("content-type"),
        /javascript/
    );
    assert.equal((await fetch(base + "/missing.js")).status, 404);
    assert.equal((await fetch(base + "/unknown")).status, 404);
    assert.equal(
        (await fetch(base + "/planning", { method: "POST" })).status,
        405
    );
    assert.deepEqual(await (await fetch(base + "/healthz")).json(), {
        status: "ok"
    });
    const logout = await fetch(base + "/webAurion/_local/logout", {
        method: "POST",
        headers: { Origin: base }
    });
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
    assert.match(logout.headers.get("set-cookie"), /HttpOnly/);
    assert.match(logout.headers.get("set-cookie"), /Secure/);
    assert.equal(
        (await fetch(base + "/webAurion/_local/logout", { method: "GET" }))
            .status,
        405
    );
    assert.equal(
        (
            await fetch(base + "/webAurion/_local/logout", {
                method: "POST",
                headers: { Origin: "https://other.example" }
            })
        ).status,
        403
    );
    assert.equal(
        (await fetch(base + "/_api/not-allowed", { method: "POST" })).status,
        404
    );
    assert.equal(
        (await fetch(base + "/_clubs/posts/last", { method: "POST" })).status,
        404
    );
    assert.equal(
        (
            await fetch(base + "/_api/github", {
                method: "POST",
                headers: {
                    Origin: "https://other.example",
                    "Content-Type": "application/json"
                },
                body: "{}"
            })
        ).status,
        403
    );
    assert.equal(
        (
            await fetch(base + "/_api/github", {
                method: "POST",
                headers: { "Content-Type": "text/plain" },
                body: "{}"
            })
        ).status,
        415
    );
    // An encoded separator must not escape the static directory.
    const traversal = await new Promise((resolve) => {
        http.get(base + "/..%2Fpackage.json", (res) => {
            res.resume();
            resolve(res.statusCode);
        });
    });
    assert.equal(traversal, 403);
});
