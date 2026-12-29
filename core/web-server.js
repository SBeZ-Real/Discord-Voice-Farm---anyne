"use strict";

const http = require("http");
const {
    VERSION,
    MAX_JSON_BODY_BYTES,
    AUTH_MAX_FAILS,
    AUTH_LOCKOUT_MS,
} = require("./constants");
const { safeCompare, isLocalAddress } = require("./utils");

const MAX_AUTH_ENTRIES = 2000;

function getFallbackDashboardHtml() {
    return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Discord Voice Farm v${VERSION}</title></head><body style="background:#0e1015;color:#eef1f6;font-family:system-ui,sans-serif;padding:24px"><h1>Discord Voice Farm v${VERSION}</h1><p>File <code>core/dashboard.js</code> chưa sẵn sàng. API vẫn đang hoạt động.</p></body></html>`;
}

function loadDashboardHtml() {
    try {
        const mod = require("./dashboard");
        if (mod && typeof mod.getDashboardHtml === "function") {
            return mod.getDashboardHtml();
        }
    } catch (_) { }
    return getFallbackDashboardHtml();
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        let failed = false;

        req.on("data", chunk => {
            if (failed) return;
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            total += buf.length;
            if (total > maxBytes) {
                failed = true;
                req.destroy();
                const err = new Error("Payload quá lớn (tối đa 1MB).");
                err.statusCode = 413;
                reject(err);
                return;
            }
            chunks.push(buf);
        });

        req.on("end", () => {
            if (failed) return;
            const raw = chunks.length > 0 ? Buffer.concat(chunks).toString("utf8") : "";
            if (!raw.trim()) return resolve({});
            try {
                resolve(JSON.parse(raw));
            } catch (_) {
                const err = new Error("JSON không hợp lệ.");
                err.statusCode = 400;
                reject(err);
            }
        });

        req.on("error", err => {
            if (!failed) reject(err);
        });
    });
}

function extractAuthToken(req) {
    const xAuth = req.headers["x-auth-token"];
    if (typeof xAuth === "string" && xAuth.trim()) return xAuth.trim();

    const authorization = req.headers.authorization;
    if (typeof authorization === "string") {
        const m = authorization.match(/^Bearer\s+(.+)$/i);
        if (m && m[1].trim()) return m[1].trim();
    }
    return "";
}

function getCorsHeaders() {
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, X-Auth-Token, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
    };
}

function sendJson(res, status, obj, extraHeaders = {}) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...getCorsHeaders(),
        ...extraHeaders,
    });
    res.end(body);
}

class AuthThrottle {
    constructor(maxFails = AUTH_MAX_FAILS, lockoutMs = AUTH_LOCKOUT_MS) {
        this.maxFails = maxFails;
        this.lockoutMs = lockoutMs;
        this.map = new Map();
    }

    prune() {
        if (this.map.size <= MAX_AUTH_ENTRIES) return;
        const now = Date.now();
        for (const [ip, rec] of this.map.entries()) {
            if (rec.lockedUntil <= now && rec.fails === 0) this.map.delete(ip);
        }
        if (this.map.size > MAX_AUTH_ENTRIES) {
            const firstKey = this.map.keys().next().value;
            this.map.delete(firstKey);
        }
    }

    getLockRemainingSec(ip) {
        const rec = this.map.get(ip);
        if (!rec || !rec.lockedUntil) return 0;
        const left = rec.lockedUntil - Date.now();
        if (left <= 0) {
            rec.lockedUntil = 0;
            rec.fails = 0;
            return 0;
        }
        return Math.ceil(left / 1000);
    }

    recordFail(ip) {
        this.prune();
        const now = Date.now();
        let rec = this.map.get(ip);
        if (!rec || (rec.lockedUntil && rec.lockedUntil <= now)) {
            rec = { fails: 0, lockedUntil: 0 };
            this.map.set(ip, rec);
        }
        rec.fails += 1;
        if (rec.fails >= this.maxFails) {
            rec.lockedUntil = now + this.lockoutMs;
            return Math.ceil(this.lockoutMs / 1000);
        }
        return 0;
    }

    recordSuccess(ip) {
        this.map.delete(ip);
    }
}

function createWebServer(manager, options = {}) {
    const host = String(options.host || "127.0.0.1");
    const port = options.port !== undefined ? Number(options.port) : 25885;
    const throttle = new AuthThrottle(options.authMaxFails || AUTH_MAX_FAILS, options.authLockoutMs || AUTH_LOCKOUT_MS);

    const server = http.createServer(async (req, res) => {
        const rawUrl = req.url || "/";
        let parsedUrl;
        try {
            parsedUrl = new URL(rawUrl, "http://localhost");
        } catch (_) {
            sendJson(res, 400, { ok: false, error: "URL không hợp lệ." });
            return;
        }
        const urlPath = parsedUrl.pathname;
        const remoteIp = (req.socket && req.socket.remoteAddress) || "unknown";
        const localReq = isLocalAddress(remoteIp);

        if (req.method === "OPTIONS") {
            res.writeHead(204, getCorsHeaders());
            res.end();
            return;
        }

        if (req.method === "GET" && urlPath === "/") {
            res.writeHead(200, {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "X-Frame-Options": "DENY",
            });
            res.end(loadDashboardHtml());
            return;
        }

        if (!urlPath.startsWith("/api/")) {
            res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            res.end("Not Found");
            return;
        }

        if (req.method === "GET" && urlPath === "/api/setup/status") {
            sendJson(res, 200, {
                ok: true,
                setupRequired: manager.isSetupRequired(),
                isLocalRequest: localReq,
                version: VERSION,
                platform: manager.platform,
                host: manager.activeBind.host,
                port: manager.activeBind.port,
                bindPublic: manager.isBindPublic(),
            });
            return;
        }

        if (req.method === "POST" && urlPath === "/api/setup/init") {
            const lockSec = throttle.getLockRemainingSec(remoteIp);
            if (lockSec > 0) {
                sendJson(res, 429, { ok: false, error: `Thử sai quá nhiều lần. Vui lòng chờ ${lockSec}s.` }, { "Retry-After": String(lockSec) });
                return;
            }
            let body;
            try {
                body = await readJsonBody(req);
            } catch (err) {
                sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
                return;
            }
            const r = await manager.completeSetup({
                password: body.password,
                setupCode: body.setupCode,
                guildId: body.guildId,
                channelId: body.channelId,
                isLocalRequest: localReq,
            });
            if (!r.ok) {
                if (r.status === 403) {
                    const locked = throttle.recordFail(remoteIp);
                    if (locked > 0) {
                        sendJson(res, 429, { ok: false, error: `Thử sai quá nhiều lần. Vui lòng chờ ${locked}s.` }, { "Retry-After": String(locked) });
                        return;
                    }
                }
                sendJson(res, r.status || 400, { ok: false, error: r.error });
                return;
            }
            throttle.recordSuccess(remoteIp);
            sendJson(res, 200, r);
            return;
        }

        const lockSec = throttle.getLockRemainingSec(remoteIp);
        if (lockSec > 0) {
            sendJson(res, 429, { ok: false, error: `Thử sai quá nhiều lần. Vui lòng chờ ${lockSec}s.` }, { "Retry-After": String(lockSec) });
            return;
        }

        const auth = extractAuthToken(req);
        if (!auth || !safeCompare(auth, manager.getWebPassword())) {
            const locked = throttle.recordFail(remoteIp);
            if (locked > 0) {
                sendJson(res, 429, { ok: false, error: `Thử sai quá nhiều lần. Vui lòng chờ ${locked}s.` }, { "Retry-After": String(locked) });
                return;
            }
            sendJson(res, 401, { ok: false, error: "Sai mật khẩu." });
            return;
        }
        throttle.recordSuccess(remoteIp);

        const setupBlocked = manager.isSetupRequired() && manager.isBindPublic();
        if (setupBlocked && req.method !== "GET") {
            sendJson(res, 403, {
                ok: false,
                setupRequired: true,
                error: "Đang chạy public với mật khẩu mặc định. Vui lòng hoàn tất thiết lập mật khẩu lần đầu trước khi thao tác.",
            });
            return;
        }

        try {
            if (req.method === "GET" && urlPath === "/api/status") {
                const tag = parsedUrl.searchParams.get("tag") || "";
                sendJson(res, 200, manager.getStatusSnapshot({ tag }));
                return;
            }

            if (req.method !== "POST") {
                sendJson(res, 405, { ok: false, error: "Method không được hỗ trợ." });
                return;
            }

            const body = await readJsonBody(req);

            if (urlPath === "/api/account/upsert") {
                const r = await manager.upsertAccountData(body);
                sendJson(res, r.ok ? 200 : 400, r.ok ? { ...r, message: `Đã lưu & chạy ${r.name}.` } : r);
                return;
            }

            if (urlPath === "/api/account/delete") {
                const r = await manager.deleteAccountByName(body.name);
                sendJson(res, r.ok ? 200 : 404, r.ok ? { ok: true, message: `Đã xóa ${body.name}.` } : r);
                return;
            }

            if (urlPath === "/api/account/pause") {
                const r = manager.pauseAccount(body.name, Number(body.minutes) || 0);
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/account/resume") {
                const r = manager.resumeAccount(body.name || "");
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/account/rejoin") {
                const r = manager.rejoinAccount(body.name || "");
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/account/start") {
                const r = await manager.startAccount(body.name || "");
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/account/stop") {
                const r = manager.stopAccount(body.name || "");
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/account/check") {
                const r = await manager.checkAccount(body.name || "");
                sendJson(res, r.status === 404 ? 404 : 200, r);
                return;
            }

            if (urlPath === "/api/account/test-proxy") {
                const r = await manager.testProxy({ proxy: body.proxy, name: body.name });
                sendJson(res, r.status === 404 ? 404 : (r.ok ? 200 : 400), r);
                return;
            }

            if (urlPath === "/api/defaults") {
                const r = await manager.updateDefaults(body);
                sendJson(res, r.ok ? 200 : 400, r);
                return;
            }

            if (urlPath === "/api/web/password") {
                const r = await manager.updateWebPassword(body);
                sendJson(res, r.ok ? 200 : (r.status || 400), r);
                return;
            }

            if (urlPath === "/api/watch") {
                const r = await manager.updateWatch(body);
                sendJson(res, r.ok ? 200 : 400, r);
                return;
            }

            if (urlPath === "/api/deadchat") {
                const r = await manager.updateDeadChat(body);
                sendJson(res, r.ok ? 200 : 400, r);
                return;
            }

            if (urlPath === "/api/deadchat/test") {
                const r = await manager.triggerDeadChatBroadcast(true);
                sendJson(res, r.ok ? 200 : 400, r.ok ? { ...r, message: `Đã gửi đồng loạt ${r.sentOk}/${r.total} acc.` } : r);
                return;
            }

            if (urlPath === "/api/roll") {
                const r = manager.rollGames(body.name || "");
                sendJson(res, r.ok ? 200 : (r.status || 404), r);
                return;
            }

            if (urlPath === "/api/reload") {
                await manager.syncFromFile("reload");
                sendJson(res, 200, { ok: true, message: "Đã tải lại accounts.json." });
                return;
            }

            sendJson(res, 404, { ok: false, error: "Endpoint không tồn tại." });
        } catch (err) {
            sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
        }
    });

    server.on("error", err => {
        if (manager && typeof manager.log === "function") {
            manager.log("WEB", `Lỗi HTTP server: ${err.message}`);
        }
    });

    return {
        server,
        listen() {
            return new Promise((resolve, reject) => {
                const onErr = err => reject(err);
                server.once("error", onErr);
                server.listen(port, host, () => {
                    server.removeListener("error", onErr);
                    const addr = server.address();
                    resolve({
                        host: typeof addr === "object" && addr ? addr.address : host,
                        port: typeof addr === "object" && addr ? addr.port : port,
                    });
                });
            });
        },
        close() {
            return new Promise(resolve => {
                try {
                    if (!server.listening) return resolve();
                    if (typeof server.closeAllConnections === "function") {
                        server.closeAllConnections();
                    }
                    server.close(() => resolve());
                } catch (_) {
                    resolve();
                }
            });
        },
    };
}

module.exports = {
    createWebServer,
    AuthThrottle,
    readJsonBody,
    loadDashboardHtml,
};
