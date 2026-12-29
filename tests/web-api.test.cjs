"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const { DEFAULT_PASSWORD } = require("../core/constants");
const { FarmManager } = require("../core/manager");
const { createWebServer } = require("../core/web-server");

const cleanups = [];

afterEach(async () => {
    while (cleanups.length > 0) {
        const fn = cleanups.pop();
        await fn();
    }
});

function makeTempDir() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvf-web-test-"));
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
}

class NoopWebSocket {
    constructor() { this.readyState = 1; }
    send() {}
    close() { this.readyState = 3; }
    terminate() { this.readyState = 3; }
}

function httpJson({ port, method = "GET", reqPath = "/", headers = {}, body = undefined }) {
    return new Promise((resolve, reject) => {
        const payload = body !== undefined ? JSON.stringify(body) : null;
        const req = http.request({
            hostname: "127.0.0.1",
            port,
            path: reqPath,
            method,
            headers: {
                ...(payload !== null ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
                ...headers,
            },
        }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const raw = Buffer.concat(chunks).toString("utf8");
                let json = null;
                try { json = JSON.parse(raw); } catch (_) {}
                resolve({ status: res.statusCode, headers: res.headers, raw, json });
            });
        });
        req.on("error", reject);
        if (payload !== null) req.write(payload);
        req.end();
    });
}

async function startTestManager({ host = "127.0.0.1", authMaxFails = 8, authLockoutMs = 60000 } = {}) {
    const dir = makeTempDir();
    const accountsFile = path.join(dir, "accounts.json");
    const manager = new FarmManager({
        platform: "test",
        defaultHost: host,
        defaultPort: 0,
        accountsFile,
        enableWeb: false,
        silentConsole: true,
        startDelayMs: 0,
        watchIntervalMs: 60000,
        WebSocketImpl: NoopWebSocket,
        discordApi: async (_m, apiPath) => {
            if (apiPath === "/users/@me") return { ok: true, status: 200, data: { username: "tester" } };
            return { ok: true, status: 200, data: [] };
        },
    });
    manager.globalConfig.web.host = host;
    manager.activeBind = { host, port: 0, enabled: true };
    manager.ensureSetupCode();
    manager.saveConfigToDisk(manager.globalConfig);

    const web = createWebServer(manager, { host: "127.0.0.1", port: 0, authMaxFails, authLockoutMs });
    const bound = await web.listen();
    manager.activeBind.port = bound.port;

    cleanups.push(async () => {
        await web.close();
        await manager.shutdown();
    });

    return { manager, port: bound.port, dir, accountsFile };
}

const TOKEN_1 = ["fake-user-id-1", "test", "dummy-signature-1"].join(".");
const TOKEN_2 = ["fake-user-id-2", "test", "dummy-signature-2"].join(".");

describe("core/web-server.js & FarmManager API", () => {
    it("handles GET /api/setup/status and localhost first-run init without setupCode", async () => {
        const { port } = await startTestManager({ host: "127.0.0.1" });

        const dash = await httpJson({ port, method: "GET", reqPath: "/" });
        assert.equal(dash.status, 200);
        assert.match(dash.headers["content-type"], /text\/html/);
        assert.match(dash.raw, /Discord Voice Farm/);

        const st = await httpJson({ port, reqPath: "/api/setup/status" });
        assert.equal(st.status, 200);
        assert.equal(st.json.ok, true);
        assert.equal(st.json.setupRequired, true);
        assert.equal(st.json.isLocalRequest, true);
        assert.equal(st.json.bindPublic, false);

        // Short password rejected
        const badInit = await httpJson({ port, method: "POST", reqPath: "/api/setup/init", body: { password: "123" } });
        assert.equal(badInit.status, 400);

        // Valid localhost init succeeds with optional guildId & channelId
        const okInit = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/setup/init",
            body: { password: "StrongPassword1!", guildId: "123456789012345678", channelId: "234567890123456789" },
        });
        assert.equal(okInit.status, 200);
        assert.equal(okInit.json.ok, true);

        const st2 = await httpJson({ port, reqPath: "/api/setup/status" });
        assert.equal(st2.json.setupRequired, false);
    });

    it("blocks mutating endpoints with 403 when setupRequired on public 0.0.0.0 bind and requires setupCode", async () => {
        const { manager, port } = await startTestManager({ host: "0.0.0.0" });
        assert.ok(manager.setupCode && manager.setupCode.length === 8);

        // Mutating endpoint blocked with 403 even with default password
        const blocked = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/roll",
            headers: { "X-Auth-Token": DEFAULT_PASSWORD },
            body: {},
        });
        assert.equal(blocked.status, 403);
        assert.equal(blocked.json.setupRequired, true);

        // GET /api/status still succeeds (no leak of setupCode or password)
        const statusRes = await httpJson({
            port,
            method: "GET",
            reqPath: "/api/status",
            headers: { Authorization: `Bearer ${DEFAULT_PASSWORD}` },
        });
        assert.equal(statusRes.status, 200);
        assert.equal(statusRes.raw.includes(manager.setupCode), false);
        assert.equal(statusRes.raw.includes(DEFAULT_PASSWORD), false);

        // Direct test of remote completeSetup check requiring setupCode
        const badCode = await manager.completeSetup({
            password: "NewPublicPassword9!",
            setupCode: "WRONG123",
            isLocalRequest: false,
        });
        assert.equal(badCode.ok, false);
        assert.equal(badCode.status, 403);

        const goodCode = await manager.completeSetup({
            password: "NewPublicPassword9!",
            setupCode: manager.setupCode,
            isLocalRequest: false,
        });
        assert.equal(goodCode.ok, true);

        // Now mutating endpoints are unlocked with the new password
        const unlocked = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/reload",
            headers: { "X-Auth-Token": "NewPublicPassword9!" },
            body: {},
        });
        assert.equal(unlocked.status, 200);
    });

    it("enforces constant-time auth failure and brute-force 429 lockout", async () => {
        const { port } = await startTestManager({ host: "127.0.0.1", authMaxFails: 4, authLockoutMs: 30000 });
        await httpJson({ port, method: "POST", reqPath: "/api/setup/init", body: { password: "RealPassword123" } });

        for (let i = 0; i < 3; i++) {
            const r = await httpJson({ port, reqPath: "/api/status", headers: { "X-Auth-Token": `wrong-${i}` } });
            assert.equal(r.status, 401);
        }
        const locked = await httpJson({ port, reqPath: "/api/status", headers: { "X-Auth-Token": "wrong-final" } });
        assert.equal(locked.status, 429);
        assert.ok(Number(locked.headers["retry-after"]) > 0);

        // Even right password is blocked while IP is locked
        const blockedGood = await httpJson({ port, reqPath: "/api/status", headers: { "X-Auth-Token": "RealPassword123" } });
        assert.equal(blockedGood.status, 429);
    });

    it("supports full CRUD, keep-token-on-blank, proxy set/clear, defaults, password, watch, deadchat, logs filter, and zero secret leaks", async () => {
        const { manager, port } = await startTestManager({ host: "127.0.0.1" });
        const initPw = "DashPassword123!";
        await httpJson({ port, method: "POST", reqPath: "/api/setup/init", body: { password: initPw } });
        const auth = { "X-Auth-Token": initPw };

        // Upsert account with secret proxy credentials
        const up1 = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/account/upsert",
            headers: auth,
            body: {
                name: "MainAcc",
                token: TOKEN_1,
                guildId: "123456789012345678",
                channelId: "234567890123456789",
                proxy: "socks5://proxyuser:SuperSecretProxyPw@127.0.0.1:1080",
            },
        });
        assert.equal(up1.status, 200);
        assert.equal(up1.json.hasProxy, true);
        assert.equal(up1.json.proxyMasked, "socks5://***@127.0.0.1:1080");

        // Update with blank token -> keeps TOKEN_1; omitting proxy -> keeps proxy
        const up2 = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/account/upsert",
            headers: auth,
            body: { originalName: "MainAcc", name: "MainAcc", token: "", status: "dnd" },
        });
        assert.equal(up2.status, 200);
        assert.equal(manager.findClientByName("MainAcc").acc.token, TOKEN_1);
        assert.equal(up2.json.hasProxy, true);

        // Verify /api/status leaks NO raw token, NO password, NO proxy credentials
        const status1 = await httpJson({ port, reqPath: "/api/status", headers: auth });
        assert.equal(status1.status, 200);
        assert.equal(status1.raw.includes(TOKEN_1), false);
        assert.equal(status1.raw.includes(initPw), false);
        assert.equal(status1.raw.includes("SuperSecretProxyPw"), false);
        assert.equal(status1.raw.includes("proxyuser"), false);
        assert.equal(status1.json.accounts[0].proxyMasked, "socks5://***@127.0.0.1:1080");

        // Explicit proxy clear with ""
        const up3 = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/account/upsert",
            headers: auth,
            body: { originalName: "MainAcc", name: "MainAcc", proxy: "" },
        });
        assert.equal(up3.status, 200);
        assert.equal(up3.json.hasProxy, false);

        // Invalid proxy rejected
        const upBadProxy = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/account/upsert",
            headers: auth,
            body: { name: "BadAcc", token: TOKEN_2, proxy: "ftp://127.0.0.1:21" },
        });
        assert.equal(upBadProxy.status, 400);

        // Defaults update
        const defRes = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/defaults",
            headers: auth,
            body: { guildId: "123456789012345678", channelId: "234567890123456789", gameSlots: 4, stream: false },
        });
        assert.equal(defRes.status, 200);
        assert.equal(defRes.json.defaults.gameSlots, 4);
        assert.equal(defRes.json.defaults.stream, false);

        // Watch & DeadChat validation
        const badWatch = await httpJson({ port, method: "POST", reqPath: "/api/watch", headers: auth, body: { enabled: true, userId: "invalid" } });
        assert.equal(badWatch.status, 400);
        const okWatch = await httpJson({ port, method: "POST", reqPath: "/api/watch", headers: auth, body: { enabled: true, userId: "345678901234567890" } });
        assert.equal(okWatch.status, 200);

        const badDc = await httpJson({ port, method: "POST", reqPath: "/api/deadchat", headers: auth, body: { enabled: true, channelId: "nope" } });
        assert.equal(badDc.status, 400);
        const badDcStagger = await httpJson({ port, method: "POST", reqPath: "/api/deadchat", headers: auth, body: { staggerMs: 10 } });
        assert.equal(badDcStagger.status, 400);
        const okDc = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/deadchat",
            headers: auth,
            body: { enabled: true, channelId: "456789012345678901", intervalMinutes: 15, staggerMs: 300, message: "Dead?" },
        });
        assert.equal(okDc.status, 200);

        // Logs filter
        manager.log("CUSTOMTAG", "hello filter test");
        const filtered = await httpJson({ port, reqPath: "/api/status?tag=CUSTOMTAG", headers: auth });
        assert.equal(filtered.status, 200);
        assert.ok(filtered.json.logs.length >= 1);
        assert.ok(filtered.json.logs.every((l) => l.tag === "CUSTOMTAG"));

        // Web password update
        const badPw = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/web/password",
            headers: auth,
            body: { currentPassword: "wrong", newPassword: "NewPassword999!" },
        });
        assert.equal(badPw.status, 403);

        const okPw = await httpJson({
            port,
            method: "POST",
            reqPath: "/api/web/password",
            headers: auth,
            body: { currentPassword: initPw, newPassword: "NewPassword999!" },
        });
        assert.equal(okPw.status, 200);

        const oldAuthFail = await httpJson({ port, reqPath: "/api/status", headers: auth });
        assert.equal(oldAuthFail.status, 401);

        const newAuth = { "X-Auth-Token": "NewPassword999!" };
        const delRes = await httpJson({ port, method: "POST", reqPath: "/api/account/delete", headers: newAuth, body: { name: "MainAcc" } });
        assert.equal(delRes.status, 200);
        const delMissing = await httpJson({ port, method: "POST", reqPath: "/api/account/delete", headers: newAuth, body: { name: "MainAcc" } });
        assert.equal(delMissing.status, 404);
    });
});
