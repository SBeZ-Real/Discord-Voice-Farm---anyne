"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const ROOT_DIR = path.resolve(__dirname, "..");
const TM_PATH = path.join(ROOT_DIR, "tools", "tampermonkey", "discord-lite-manager.user.js");
const TM_README = path.join(ROOT_DIR, "tools", "tampermonkey", "README.md");
const SB_PATH = path.join(ROOT_DIR, "tools", "sunbird", "server-commander.js");
const SB_README = path.join(ROOT_DIR, "tools", "sunbird", "README.md");

function collectProjectFiles(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            collectProjectFiles(full, out);
        } else if (entry.isFile()) {
            out.push(full);
        }
    }
    return out;
}

function createFakeElement(tag) {
    const listeners = new Map();
    const classes = new Set();
    const attrs = new Map();
    const node = {
        tagName: String(tag || "div").toUpperCase(),
        id: "",
        className: "",
        type: "",
        value: "",
        checked: false,
        textContent: "",
        style: { cssText: "", left: "", top: "", right: "", bottom: "", display: "" },
        children: [],
        parentNode: null,
        classList: {
            add(...cls) { cls.forEach((c) => classes.add(c)); },
            remove(...cls) { cls.forEach((c) => classes.delete(c)); },
            toggle(c, force) {
                if (force === undefined) {
                    if (classes.has(c)) { classes.delete(c); return false; }
                    classes.add(c); return true;
                }
                if (force) classes.add(c);
                else classes.delete(c);
                return Boolean(force);
            },
            contains(c) { return classes.has(c); },
        },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        appendChild(child) {
            child.parentNode = node;
            node.children.push(child);
            return child;
        },
        remove() {
            if (node.parentNode) {
                node.parentNode.children = node.parentNode.children.filter((c) => c !== node);
                node.parentNode = null;
            }
        },
        addEventListener(evt, fn) {
            if (!listeners.has(evt)) listeners.set(evt, []);
            listeners.get(evt).push(fn);
        },
        dispatchEvent(evt) {
            const list = listeners.get(evt.type) || [];
            for (const fn of list) fn(evt);
        },
        click() { node.dispatchEvent({ type: "click", target: node }); },
        focus() {},
        select() {},
        getBoundingClientRect() { return { left: 10, top: 10, width: 44, height: 44 }; },
    };
    return node;
}

function loadSunbirdPlugin({ fetchImpl, storageSeed = {}, discordRequestImpl, authToken = "fake.token.value1234567890" }) {
    const source = fs.readFileSync(SB_PATH, "utf8");
    const cjsSource = source.replace(/\bexport\s+default\s+\{/, "module.exports = {");
    const store = new Map(Object.entries(storageSeed));
    const commands = new Map();
    const toasts = [];
    const timers = [];

    const phoenix = {
        storage: {
            async get(k) { return store.has(k) ? store.get(k) : undefined; },
            async set(k, v) { store.set(k, v); },
        },
        ui: {
            showToast(msg) { toasts.push(String(msg)); },
        },
        commands: {
            register(def) {
                commands.set(def.name, def);
                return () => { commands.delete(def.name); };
            },
        },
        discord: {
            getToken() { return authToken; },
            getAnalyticsToken() { return "analytics-tok"; },
            ...(discordRequestImpl ? { request: discordRequestImpl } : {}),
        },
        fetch: fetchImpl,
    };

    const mod = { exports: {} };
    const sandbox = {
        module: mod,
        exports: mod.exports,
        phoenix,
        globalThis: {},
        URL,
        TextEncoder,
        AbortController,
        console: { log() {}, warn() {}, error() {} },
        setTimeout(fn, ms) {
            const id = timers.length + 1;
            const handle = setTimeout(fn, Math.min(Number(ms) || 0, 5));
            timers.push(handle);
            return handle;
        },
        clearTimeout(id) {
            clearTimeout(id);
        },
    };
    sandbox.globalThis = sandbox;
    sandbox.globalThis.phoenix = phoenix;

    vm.runInNewContext(cjsSource, sandbox, { filename: SB_PATH });
    return {
        plugin: mod.exports,
        commands,
        store,
        toasts,
        cleanupTimers() {
            for (const t of timers) clearTimeout(t);
        },
    };
}

describe("Project-wide forbidden host check", () => {
    it("contains zero occurrences of fr3.spaceify.eu anywhere in the project (excluding tests/)", () => {
        const files = collectProjectFiles(ROOT_DIR).filter(
            (f) => path.resolve(f) !== path.resolve(__filename)
        );
        const hits = [];
        for (const f of files) {
            const text = fs.readFileSync(f, "utf8");
            if (text.toLowerCase().includes("fr3.spaceify.eu")) {
                hits.push(path.relative(ROOT_DIR, f));
            }
        }
        assert.deepEqual(hits, [], `Found forbidden personal domain in: ${hits.join(", ")}`);
    });

    it("addons contain zero hardcoded port 25885 or personal globals", () => {
        for (const file of [TM_PATH, TM_README, SB_PATH, SB_README]) {
            const text = fs.readFileSync(file, "utf8");
            assert.equal(text.includes("25885"), false, `Hardcoded 25885 found in ${path.basename(file)}`);
            assert.equal(text.includes("__spaceifyReq"), false, `Global leak __spaceifyReq in ${path.basename(file)}`);
            assert.equal(text.includes("__badgeFarmer"), false, `Global leak __badgeFarmer in ${path.basename(file)}`);
        }
    });
});

describe("Tampermonkey userscript v2.1.0", () => {
    it("passes node --check syntax verification", () => {
        execFileSync(process.execPath, ["--check", TM_PATH], { stdio: "pipe" });
    });

    it("has clean metadata, Dark Slate tokens, and no prompt/confirm/alert/innerHTML", () => {
        const code = fs.readFileSync(TM_PATH, "utf8");
        assert.match(code, /@version\s+2\.1\.0/);
        assert.match(code, /@connect\s+localhost/);
        assert.match(code, /@connect\s+127\.0\.0\.1/);
        assert.match(code, /@connect\s+\*/);
        assert.doesNotMatch(code, /\b(prompt|confirm|alert)\s*\(/);
        assert.doesNotMatch(code, /\.innerHTML\s*=/);
        assert.match(code, /#0e1015/);
        assert.match(code, /#161922/);
        assert.match(code, /#282d3e/);
        assert.match(code, /#5865f2/);
        assert.match(code, /defaultFarmGameTime:\s*false/);
        assert.match(code, /proxy/i);
        assert.match(code, /switchAccountByToken/);
        assert.match(code, /normalizeServerUrl/);
    });

    it("loads in VM sandbox, renders modal, and never sends network requests when serverUrl is empty", () => {
        const code = fs.readFileSync(TM_PATH, "utf8");
        const requests = [];
        const menuCommands = [];
        const store = new Map();
        const docListeners = new Map();
        const head = createFakeElement("head");
        const body = createFakeElement("body");

        const document = {
            head,
            body,
            createElement: (tag) => createFakeElement(tag),
            createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }),
            querySelectorAll: () => [],
            addEventListener: (evt, fn) => {
                if (!docListeners.has(evt)) docListeners.set(evt, []);
                docListeners.get(evt).push(fn);
            },
        };

        const win = {
            innerWidth: 1280,
            innerHeight: 720,
            location: { href: "https://discord.com/channels/@me" },
            localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
            addEventListener() {},
        };

        const intervals = [];
        const sandbox = {
            window: win,
            document,
            navigator: {},
            URL,
            console,
            setTimeout: (fn, ms) => setTimeout(fn, ms),
            clearTimeout,
            setInterval: (fn) => { const h = setInterval(fn, 60000); intervals.push(h); return h; },
            clearInterval,
            GM_getValue: (k, def) => (store.has(k) ? store.get(k) : def),
            GM_setValue: (k, v) => { store.set(k, v); },
            GM_xmlhttpRequest: (opts) => { requests.push(opts); },
            GM_registerMenuCommand: (label, fn) => { menuCommands.push({ label, fn }); },
            fetch: async () => { requests.push({ fetch: true }); return { ok: false }; },
        };

        try {
            vm.runInNewContext(code, sandbox, { filename: TM_PATH });
            assert.equal(menuCommands.length, 1);
            // Open modal via registered menu command and verify no network call fires.
            menuCommands[0].fn();
            assert.equal(requests.length, 0);
        } finally {
            for (const h of intervals) clearInterval(h);
        }
    });
});

describe("Sunbird server-commander v2.1.0", () => {
    it("passes node --check syntax verification", () => {
        execFileSync(process.execPath, ["--check", SB_PATH], { stdio: "pipe" });
    });

    it("registers /farm, /spaceify alias (same handler), and /badgefarm, and unregisters cleanly", async () => {
        const env = loadSunbirdPlugin({
            fetchImpl: async () => ({ status: 200, text: async () => JSON.stringify({ accounts: [] }) }),
        });
        await env.plugin.start();
        assert.ok(env.commands.has("farm"));
        assert.ok(env.commands.has("spaceify"));
        assert.ok(env.commands.has("badgefarm"));
        assert.equal(env.commands.get("farm").execute, env.commands.get("spaceify").execute);
        env.plugin.stop();
        assert.equal(env.commands.size, 0);
        env.cleanupTimers();
    });

    it("/farm config normalizes URL without http:// and rejects 1-arg missing URL or missing password", async () => {
        const seenUrls = [];
        const env = loadSunbirdPlugin({
            fetchImpl: async (url) => {
                seenUrls.push(url);
                return { status: 200, text: async () => JSON.stringify({ ok: true, accounts: [{ name: "A" }] }) };
            },
        });
        await env.plugin.start();
        const farm = env.commands.get("farm").execute;

        // 1-arg password when no URL saved yet -> clear error, no request
        const r1 = await farm({ action: "config", arg1: "secret123" });
        assert.match(r1.content, /Chưa cấu hình URL server/i);
        assert.equal(seenUrls.length, 0);

        // 1-arg URL without password -> clear error, no request
        const r2 = await farm({ action: "config", arg1: "127.0.0.1:4567" });
        assert.match(r2.content, /Thiếu mật khẩu/i);
        assert.equal(seenUrls.length, 0);

        // 2-arg invalid URL -> clear error, no request
        const r3 = await farm({ action: "config", arg1: "not_a_host", arg2: "secret123" });
        assert.match(r3.content, /URL không hợp lệ/i);
        assert.equal(seenUrls.length, 0);

        // 2-arg without http:// -> auto-prepends http:// and hits /api/status
        const r4 = await farm({ action: "config", arg1: "127.0.0.1:4567", arg2: "secret123" });
        assert.match(r4.content, /Kết nối server OK/);
        assert.equal(seenUrls[0], "http://127.0.0.1:4567/api/status");
        assert.equal(env.store.get("vf_server_url"), "http://127.0.0.1:4567");

        // 1-arg password AFTER URL is saved -> succeeds
        const r5 = await farm({ action: "config", arg1: "newsecret" });
        assert.match(r5.content, /Kết nối server OK/);
        assert.equal(seenUrls[1], "http://127.0.0.1:4567/api/status");

        env.plugin.stop();
        env.cleanupTimers();
    });

    it("VarietyFarmer stops after maxConsecutiveErrors (5) on repeated HTTP 500 errors", async () => {
        let scienceCalls = 0;
        const catalog = [
            { id: "1001", name: "Game1", executables: [{ os: "win32", name: "game1.exe", is_launcher: false }] },
            { id: "1002", name: "Game2", executables: [{ os: "win32", name: "game2.exe", is_launcher: false }] },
        ];

        const env = loadSunbirdPlugin({
            discordRequestImpl: async ({ method, url }) => {
                if (method === "GET" && url === "/applications/detectable") {
                    return { ok: true, status: 200, body: JSON.stringify(catalog) };
                }
                if (method === "POST" && url === "/science") {
                    scienceCalls++;
                    return { ok: false, status: 500, body: JSON.stringify({ error: "boom" }) };
                }
                return { ok: false, status: 404, body: "{}" };
            },
            fetchImpl: async () => ({ status: 500, text: async () => "{}" }),
        });

        await env.plugin.start();
        const badgefarm = env.commands.get("badgefarm").execute;
        badgefarm({ action: "start" });

        // Wait for 5 retries (timers clamped to <=5ms in sandbox)
        const deadline = Date.now() + 2000;
        while (Date.now() < deadline) {
            const st = badgefarm({ action: "status" }).content;
            if (st.includes("Đang dừng") && scienceCalls >= 5) break;
            await new Promise((r) => setTimeout(r, 15));
        }

        const finalStatus = badgefarm({ action: "status" }).content;
        assert.equal(scienceCalls, 5, `Expected VarietyFarmer to abort after 5 HTTP 500s, got ${scienceCalls}`);
        assert.match(finalStatus, /Đang dừng/);
        assert.match(finalStatus, /HTTP 500/);
        assert.ok(env.toasts.some((t) => t.includes("5 lần") && t.includes("HTTP 500")));

        env.plugin.stop();
        env.cleanupTimers();
    });
});
