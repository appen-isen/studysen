const { getDefaultConfig } = require("expo/metro-config");
const {
    proxyWebAurion,
    proxyClubPosts,
    proxyAppApi
} = require("./scripts/webaurion-proxy.cjs");

const config = getDefaultConfig(__dirname);
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
    const metroMiddleware = enhanceMiddleware
        ? enhanceMiddleware(middleware, server)
        : middleware;
    return (req, res, next) => {
        const pathname = req.url.split("?")[0];
        if (pathname.startsWith("/_api/")) return proxyAppApi(req, res);
        if (pathname.startsWith("/_clubs/")) return proxyClubPosts(req, res);
        if (pathname === "/webAurion" || pathname.startsWith("/webAurion/")) {
            proxyWebAurion(req, res);
            return;
        }
        return metroMiddleware(req, res, next);
    };
};

module.exports = config;
