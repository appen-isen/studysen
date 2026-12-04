const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { PassThrough } = require("node:stream");
const { once } = require("node:events");

test("relay forwards POST and session cookie, rewrites redirects and development cookies", async () => {
    let options;
    const outgoing = new PassThrough();
    let body = "";
    outgoing.on("data", (chunk) => {
        body += chunk;
    });
    outgoing.setTimeout = () => {};
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync("scripts/webaurion-proxy.cjs", "utf8"), {
        module,
        URL,
        require: () => ({
            request: (opts, callback) => {
                options = opts;
                outgoing.on("finish", () => {
                    const response = new PassThrough();
                    response.statusCode = 302;
                    response.headers = {
                        location:
                            "https://web.isen-ouest.fr/webAurion/faces/Planning.xhtml",
                        "set-cookie": [
                            "JSESSIONID=test; Path=/webAurion; Domain=web.isen-ouest.fr; Secure; HttpOnly"
                        ],
                        "cache-control": "public"
                    };
                    callback(response);
                    response.end("redirect");
                });
                return outgoing;
            }
        })
    });
    const req = new PassThrough();
    req.url = "/webAurion/login";
    req.method = "POST";
    req.headers = {
        cookie: "other=private; JSESSIONID=test",
        "content-type": "application/x-www-form-urlencoded"
    };
    const res = new PassThrough();
    res.resume();
    let headers;
    res.writeHead = (status, value) => {
        assert.equal(status, 302);
        headers = value;
    };
    const finished = once(res, "finish");
    module.exports.proxyWebAurion(req, res);
    req.end("username=p_nom&password=test");
    await finished;
    assert.equal(options.hostname, "web.isen-ouest.fr");
    assert.equal(options.path, "/webAurion/login");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.cookie.trim(), "JSESSIONID=test");
    assert.equal(body, "username=p_nom&password=test");
    assert.equal(headers.location, "/webAurion/faces/Planning.xhtml");
    assert.equal(
        headers["set-cookie"][0],
        "JSESSIONID=test; Path=/webAurion; HttpOnly; SameSite=Lax"
    );
    assert.equal(headers["cache-control"], "no-store");
});
