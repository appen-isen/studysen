const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function loadConfig(enhanceMiddleware, proxyWebAurion) {
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync("metro.config.js", "utf8"), {
        module,
        __dirname: process.cwd(),
        require: (id) => {
            if (id === "expo/metro-config")
                return {
                    getDefaultConfig: () => ({ server: { enhanceMiddleware } })
                };
            if (id === "./scripts/webaurion-proxy.cjs")
                return { proxyWebAurion };
            throw new Error(`Unexpected import: ${id}`);
        }
    });
    return module.exports;
}

for (const withExistingEnhancer of [false, true]) {
    test(`non-Aurion requests reach the next Expo handler (existing enhancer: ${withExistingEnhancer})`, () => {
        let reachedNext = false;
        const req = { url: "/" };
        const res = {};
        const next = () => {
            reachedNext = true;
        };
        const metro = (request, response, callback) => {
            assert.equal(request, req);
            assert.equal(response, res);
            callback();
        };
        const config = loadConfig(
            withExistingEnhancer ? (middleware) => middleware : undefined,
            () => assert.fail("Unexpected proxy request")
        );
        config.server.enhanceMiddleware(metro, {})(req, res, next);
        assert.equal(reachedNext, true);
    });
}

test("only Aurion routes are intercepted, including requests with query strings", () => {
    const proxied = [];
    const passed = [];
    const config = loadConfig(undefined, (req) => proxied.push(req.url));
    const handler = config.server.enhanceMiddleware(
        (req, res, next) => next(),
        {}
    );
    for (const url of [
        "/webAurion",
        "/webAurion/login?test=1",
        "/webAurion-other",
        "/index.bundle?platform=web"
    ]) {
        handler({ url }, {}, () => passed.push(url));
    }
    assert.deepEqual(proxied, ["/webAurion", "/webAurion/login?test=1"]);
    assert.deepEqual(passed, [
        "/webAurion-other",
        "/index.bundle?platform=web"
    ]);
});
