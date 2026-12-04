const https = require("node:https");

// Fixed upstreams only. No credentials or response bodies are logged.
function sameOrigin(req, res) {
    if (!req.headers.origin) return true;
    try {
        if (new URL(req.headers.origin).host === req.headers.host) return true;
    } catch {}
    res.writeHead(403, { "Cache-Control": "no-store" });
    res.end("Origine de la requête refusée.");
    return false;
}

function proxyWebAurion(req, res, { secureCookies = false } = {}) {
    if (!["GET", "POST", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end();
        return;
    }
    if (req.method === "POST" && !sameOrigin(req, res)) return;
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname !== "/webAurion" && !pathname.startsWith("/webAurion/")) {
        res.writeHead(404);
        res.end();
        return;
    }
    if (pathname === "/webAurion/_local/logout") {
        if (req.method !== "POST") {
            res.writeHead(405);
            res.end();
            return;
        }
        res.writeHead(204, {
            "Cache-Control": "no-store",
            "Set-Cookie": ["/webAurion", "/"].map(
                (path) =>
                    "JSESSIONID=; Path=" +
                    path +
                    "; Max-Age=0; HttpOnly; SameSite=Lax" +
                    (secureCookies ? "; Secure" : "")
            )
        });
        res.end();
        return;
    }
    const upstream = https.request(
        {
            hostname: "web.isen-ouest.fr",
            path: req.url,
            method: req.method,
            headers: {
                accept: req.headers.accept || "text/html",
                "accept-language": req.headers["accept-language"] || "fr-FR",
                ...(req.headers["content-type"] && {
                    "content-type": req.headers["content-type"]
                }),
                ...(req.headers.cookie && {
                    cookie: req.headers.cookie
                        .split(";")
                        .filter((cookie) =>
                            cookie.trim().startsWith("JSESSIONID=")
                        )
                        .join(";")
                })
            }
        },
        (response) => {
            const headers = { ...response.headers };
            delete headers["transfer-encoding"];
            delete headers.connection;
            headers["cache-control"] = "no-store";
            if (headers.location) {
                const target = new URL(
                    headers.location,
                    "https://web.isen-ouest.fr"
                );
                if (
                    target.origin === "https://web.isen-ouest.fr" &&
                    (target.pathname === "/webAurion" ||
                        target.pathname.startsWith("/webAurion/"))
                ) {
                    headers.location =
                        target.pathname + target.search + target.hash;
                }
            }
            if (headers["set-cookie"]) {
                headers["set-cookie"] = headers["set-cookie"].map((cookie) => {
                    let local = cookie.replace(/;\s*Domain=[^;]+/gi, "");
                    if (!secureCookies)
                        local = local.replace(/;\s*Secure\b/gi, "");
                    else if (!/;\s*Secure\b/i.test(local)) local += "; Secure";
                    if (!/;\s*SameSite=/i.test(local))
                        local += "; SameSite=Lax";
                    return local;
                });
            }
            res.writeHead(response.statusCode || 502, headers);
            response.on("error", () => res.destroy());
            response.pipe(res);
        }
    );
    upstream.setTimeout(15000, () =>
        upstream.destroy(new Error("Upstream timeout"))
    );
    upstream.on("error", () => {
        if (!res.headersSent) {
            res.writeHead(502, {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store"
            });
            res.end("Le serveur WebAurion est momentanément inaccessible.");
        } else {
            res.destroy();
        }
    });
    req.on("aborted", () => upstream.destroy());
    req.pipe(upstream);
}

// Only the two read-only Clubs routes. Never forward Aurion cookies or headers.
function proxyClubPosts(req, res) {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname.slice("/_clubs".length);
    if (
        req.method !== "GET" ||
        !["/posts/last", "/posts/last/id"].includes(path)
    ) {
        res.writeHead(404);
        res.end();
        return;
    }
    const params = new URLSearchParams();
    for (const key of ["campus", "offset"]) {
        const value = url.searchParams.get(key);
        if (value !== null && /^\d{1,8}$/.test(value)) params.set(key, value);
    }
    const upstream = https.get(
        {
            hostname: "studysen.fr",
            path: "/v1" + path + "?" + params,
            headers: { accept: "application/json" }
        },
        (response) => {
            res.writeHead(response.statusCode || 502, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff"
            });
            response.on("error", () => res.destroy());
            response.pipe(res);
        }
    );
    upstream.setTimeout(8000, () => upstream.destroy());
    upstream.on("error", () => {
        if (res.headersSent) {
            res.destroy();
            return;
        }
        res.writeHead(502);
        res.end();
    });
}
// Browser features use the same origin in development and production.
function proxyAppApi(req, res) {
    const url = new URL(req.url, "http://localhost");
    const route = url.pathname.slice("/_api".length);
    const writing =
        req.method === "POST" &&
        ["/github", "/telemetry/submit"].includes(route);
    const allowed =
        writing ||
        (["GET", "HEAD"].includes(req.method) &&
            ["/ping", "/ping/"].includes(route));
    if (!allowed) {
        res.writeHead(404);
        res.end();
        return;
    }
    if (!sameOrigin(req, res)) return;
    if (
        writing &&
        !req.headers["content-type"]?.startsWith("application/json")
    ) {
        res.writeHead(415);
        res.end();
        return;
    }
    if (Number(req.headers["content-length"] || 0) > 15 * 1024 * 1024) {
        res.writeHead(413);
        res.end();
        return;
    }
    const upstream = https.request(
        {
            hostname: "studysen.fr",
            path: "/v1" + route,
            method: req.method,
            headers: {
                accept: "application/json",
                "content-type": "application/json"
            }
        },
        (response) => {
            res.writeHead(response.statusCode || 502, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store"
            });
            response.on("error", () => res.destroy());
            response.pipe(res);
        }
    );
    upstream.setTimeout(15000, () => upstream.destroy());
    upstream.on("error", () => {
        if (res.headersSent) {
            res.destroy();
            return;
        }
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(
            JSON.stringify({ error: "Service momentanément inaccessible" })
        );
    });
    req.on("aborted", () => upstream.destroy());
    req.pipe(upstream);
}
module.exports = { proxyWebAurion, proxyClubPosts, proxyAppApi };
