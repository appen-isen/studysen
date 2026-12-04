const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {
    proxyWebAurion,
    proxyClubPosts,
    proxyAppApi
} = require("../scripts/webaurion-proxy.cjs");

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".ttf": "font/ttf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".webp": "image/webp"
};

function createWebServer({
    directory = path.join(__dirname, "../dist"),
    secureCookies = false,
    trustProxy = false
} = {}) {
    const root = fs.realpathSync(directory);
    return http.createServer((req, res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "same-origin");
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
        let pathname;
        try {
            pathname = decodeURIComponent(
                new URL(req.url, "http://localhost").pathname
            );
        } catch {
            res.writeHead(400);
            res.end();
            return;
        }
        if (pathname === "/webAurion" || pathname.startsWith("/webAurion/")) {
            return proxyWebAurion(req, res, {
                secureCookies:
                    secureCookies ||
                    Boolean(req.socket.encrypted) ||
                    (trustProxy && req.headers["x-forwarded-proto"] === "https")
            });
        }
        if (pathname.startsWith("/_clubs/")) return proxyClubPosts(req, res);
        if (pathname.startsWith("/_api/")) return proxyAppApi(req, res);
        if (pathname === "/healthz") {
            res.writeHead(200, {
                "Content-Type": "application/json",
                "Cache-Control": "no-store"
            });
            res.end(JSON.stringify({ status: "ok" }));
            return;
        }
        if (!["GET", "HEAD"].includes(req.method)) {
            res.writeHead(405, { Allow: "GET, HEAD" });
            res.end();
            return;
        }
        const requested = path.resolve(root, "." + pathname);
        if (requested !== root && !requested.startsWith(root + path.sep)) {
            res.writeHead(403);
            res.end();
            return;
        }
        const candidates = [
            requested,
            requested + ".html",
            path.join(requested, "index.html")
        ];
        const file = candidates.find((p) => {
            try {
                return (
                    fs.statSync(p).isFile() &&
                    fs.realpathSync(p).startsWith(root + path.sep)
                );
            } catch {
                return false;
            }
        });
        if (!file) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Page introuvable");
            return;
        }
        const stat = fs.statSync(file);
        const html = path.extname(file) === ".html";
        res.writeHead(200, {
            "Content-Type":
                MIME[path.extname(file)] || "application/octet-stream",
            "Content-Length": stat.size,
            "Cache-Control": html ? "no-store" : "public, max-age=3600"
        });
        if (req.method === "HEAD") {
            res.end();
            return;
        }
        const stream = fs.createReadStream(file);
        stream.on("error", () => res.destroy());
        stream.pipe(res);
    });
}

if (require.main === module) {
    if (!fs.existsSync(path.join(__dirname, "../dist/index.html"))) {
        console.error(
            "Version web absente. Exécutez npm run build:web avant npm run start:web."
        );
        process.exitCode = 1;
    } else {
        const port = Number(process.env.PORT || 3000);
        const host = process.env.HOST || "127.0.0.1";
        createWebServer({
            secureCookies: process.env.WEB_SECURE_COOKIES === "1",
            trustProxy: process.env.WEB_TRUST_PROXY === "1"
        }).listen(port, host, () =>
            console.log(`Studysen web : http://${host}:${port}`)
        );
    }
}
module.exports = { createWebServer };
