const PLUGIN_ID = "voice-farm-commander-mobile";
const STORE_CLAIMED = "vf_bf_claimed_ids";
const STORE_SERVER_URL = "vf_server_url";
const STORE_SERVER_PW = "vf_server_pw";
const LEGACY_STORE_CLAIMED = "sc_bf_claimed_ids";
const LEGACY_STORE_URL = "sc_sp_url";
const LEGACY_STORE_PW = "sc_sp_pw";
const DEFAULT_SERVER_URL = "";
const DISCORD_API = "https://discord.com/api/v9";
const REQUEST_TIMEOUT_MS = 12000;

const SUPER_PROPS_OBJ = {
    os: "Windows",
    browser: "Discord Client",
    release_channel: "stable",
    client_version: "1.0.9175",
    os_version: "10.0.19045",
    os_arch: "x64",
    app_arch: "x64",
    system_locale: "en-US",
    browser_user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9175 Chrome/128.0.6613.186 Electron/32.2.7 Safari/537.36",
    browser_version: "32.2.7",
    client_build_number: 356000,
    native_build_number: 56000,
    client_event_source: null,
};

const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function utf8Bytes(str) {
    if (typeof TextEncoder === "function") {
        return new TextEncoder().encode(str);
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
        let code = str.charCodeAt(i);
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
            const next = str.charCodeAt(++i);
            const cp = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
            bytes.push(
                0xf0 | (cp >> 18),
                0x80 | ((cp >> 12) & 0x3f),
                0x80 | ((cp >> 6) & 0x3f),
                0x80 | (cp & 0x3f)
            );
        } else {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return bytes;
}

function toBase64(str) {
    const bytes = utf8Bytes(str);
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const n = (a << 16) | (b << 8) | c;
        out += B64_CHARS[(n >> 18) & 63];
        out += B64_CHARS[(n >> 12) & 63];
        out += i + 1 < bytes.length ? B64_CHARS[(n >> 6) & 63] : "=";
        out += i + 2 < bytes.length ? B64_CHARS[n & 63] : "=";
    }
    return out;
}

const SUPER_PROPERTIES = toBase64(JSON.stringify(SUPER_PROPS_OBJ));

function px() {
    return typeof phoenix !== "undefined" ? phoenix : (globalThis.phoenix || {});
}

function safeJson(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch (_) { return null; }
}

function notify(msg) {
    const p = px();
    try {
        if (p.ui && typeof p.ui.showToast === "function") return p.ui.showToast(msg);
        if (p.ui && typeof p.ui.toast === "function") return p.ui.toast(msg);
    } catch (_) { }
    console.log(`[VoiceFarmCmd] ${msg}`);
}

const memStore = new Map();

async function storageGet(key, fallback) {
    const p = px();
    try {
        if (p.storage && typeof p.storage.get === "function") {
            const val = await p.storage.get(key);
            if (val !== undefined && val !== null) {
                return typeof val === "string" ? (safeJson(val) ?? val) : val;
            }
        }
    } catch (_) { }
    return memStore.has(key) ? memStore.get(key) : fallback;
}

async function storageGetWithLegacy(key, legacyKey, fallback) {
    const primary = await storageGet(key, undefined);
    if (primary !== undefined && primary !== null && primary !== "") return primary;
    const legacy = await storageGet(legacyKey, undefined);
    if (legacy !== undefined && legacy !== null && legacy !== "") return legacy;
    return fallback;
}

async function storageSet(key, value) {
    memStore.set(key, value);
    const p = px();
    try {
        if (p.storage && typeof p.storage.set === "function") {
            await p.storage.set(key, typeof value === "string" ? value : JSON.stringify(value));
        }
    } catch (_) { }
}

function isValidHostOnly(host) {
    if (!host) return false;
    const lower = host.toLowerCase();
    if (lower === "localhost") return true;
    if (/^\[[0-9a-fA-F:]+\]$/.test(host)) return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
        return host.split(".").every(part => {
            const n = Number(part);
            return Number.isInteger(n) && n >= 0 && n <= 255;
        });
    }
    if (host.includes(".")) {
        const labels = host.split(".");
        if (labels.some(l => !l || l.length > 63 || !/^[a-zA-Z0-9-]+$/.test(l) || l.startsWith("-") || l.endsWith("-"))) {
            return false;
        }
        const tld = labels[labels.length - 1];
        return /^[a-zA-Z]{2,}$|^xn--[a-zA-Z0-9-]+$/.test(tld);
    }
    return false;
}

function parseUrlFallback(candidate) {
    const m = candidate.match(/^(https?):\/\/(\[[0-9a-fA-F:]+\]|[a-zA-Z0-9.-]+)(?::(\d+))?(\/[^?#]*)?(?:[?#].*)?$/i);
    if (!m) return null;
    const protocol = m[1].toLowerCase() + ":";
    const hostname = m[2];
    const port = m[3] || "";
    const pathname = m[4] || "";
    return {
        protocol,
        hostname,
        port,
        origin: `${protocol}//${hostname}${port ? ":" + port : ""}`,
        pathname,
    };
}

function normalizeServerUrl(raw) {
    const input = String(raw || "").trim();
    if (!input) {
        return { ok: false, url: "", error: "Chưa cấu hình URL server. Dùng: /farm config <url> <mat_khau>" };
    }
    if (/[\s\u0000-\u001f]/.test(input)) {
        return { ok: false, url: "", error: "URL server không được chứa khoảng trắng hoặc ký tự điều khiển." };
    }

    let candidate = input;
    let autoPrepended = false;
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input);
    if (hasScheme) {
        if (!/^https?:\/\//i.test(input)) {
            return { ok: false, url: "", error: "URL server chỉ hỗ trợ http:// hoặc https://." };
        }
    } else {
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) && !/^[a-zA-Z0-9.-]+:\d{1,5}(\/|$)/.test(input)) {
            return { ok: false, url: "", error: "URL server không hợp lệ. Ví dụ: http://<host>:<port> hoặc <ip>:<port>" };
        }
        candidate = `http://${input}`;
        autoPrepended = true;
    }

    let parsed = null;
    if (typeof URL === "function") {
        try {
            const u = new URL(candidate);
            parsed = {
                protocol: u.protocol,
                hostname: u.hostname,
                port: u.port,
                origin: u.origin,
                pathname: u.pathname,
            };
        } catch (_) {
            parsed = null;
        }
    }
    if (!parsed) parsed = parseUrlFallback(candidate);
    if (!parsed) {
        return { ok: false, url: "", error: "URL server không hợp lệ. Ví dụ: http://<host>:<port> hoặc <ip>:<port>" };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, url: "", error: "URL server chỉ hỗ trợ http:// hoặc https://." };
    }
    if (!isValidHostOnly(parsed.hostname)) {
        return { ok: false, url: "", error: "Hostname/IP server không hợp lệ. Ví dụ: <ip>:<port> hoặc https://<domain>" };
    }
    if (parsed.port) {
        const port = Number(parsed.port);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            return { ok: false, url: "", error: "Cổng server không hợp lệ (1–65535)." };
        }
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return { ok: true, url: `${parsed.origin}${cleanPath}`, autoPrepended };
}

function looksLikeUrlCandidate(raw) {
    const s = String(raw || "").trim();
    if (!s || /\s/.test(s)) return false;
    if (/^https?:\/\//i.test(s)) return true;
    return /^[a-zA-Z0-9.-]+:\d{1,5}(\/.*)?$/.test(s);
}

function validateSnowflake(raw, label) {
    const v = String(raw || "").trim();
    if (!v) return { ok: true, value: "" };
    if (!/^\d{17,20}$/.test(v)) {
        return { ok: false, value: "", error: `${label} phải là ID số (17–20 chữ số).` };
    }
    return { ok: true, value: v };
}

function validateProxyUrl(raw) {
    const v = String(raw || "").trim();
    if (!v) return { ok: true, value: "" };
    if (/\s/.test(v)) return { ok: false, value: "", error: "Proxy URL không được chứa khoảng trắng." };
    if (!/^(https?|socks5h?):\/\/[^/\s]+/i.test(v)) {
        return { ok: false, value: "", error: "Proxy chỉ hỗ trợ http://, https://, socks5:// hoặc socks5h://." };
    }
    if (typeof URL === "function") {
        try {
            const u = new URL(v);
            if (!u.hostname) return { ok: false, value: "", error: "Proxy URL thiếu hostname." };
            if (u.port) {
                const port = Number(u.port);
                if (!Number.isInteger(port) || port < 1 || port > 65535) {
                    return { ok: false, value: "", error: "Cổng proxy không hợp lệ (1–65535)." };
                }
            }
        } catch (_) {
            return { ok: false, value: "", error: "Proxy URL không hợp lệ." };
        }
    }
    return { ok: true, value: v };
}

function getAuthToken() {
    const p = px();
    try {
        if (p.discord && typeof p.discord.getToken === "function") return p.discord.getToken();
        if (p.discord && typeof p.discord.token === "string") return p.discord.token;
    } catch (_) { }
    return null;
}

function getAnalyticsToken() {
    const p = px();
    try {
        if (p.discord && typeof p.discord.getAnalyticsToken === "function") return p.discord.getAnalyticsToken();
        if (p.discord && typeof p.discord.analyticsToken === "string") return p.discord.analyticsToken;
    } catch (_) { }
    return null;
}

function getFetchImpl() {
    const p = px();
    if (p.fetch && typeof p.fetch === "function") return p.fetch;
    if (typeof globalThis.fetch === "function") return globalThis.fetch;
    return null;
}

async function fetchWithTimeout(url, options) {
    const fetchFn = getFetchImpl();
    if (!fetchFn) throw new Error("Không tìm thấy phoenix.fetch hoặc fetch.");
    if (typeof AbortController !== "function") {
        return fetchFn(url, options);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    try {
        return await fetchFn(url, { ...options, signal: ctrl.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function discordRequest(method, endpoint, body = null) {
    const p = px();
    const url = endpoint.startsWith("http") ? endpoint : `${DISCORD_API}${endpoint}`;
    const headers = {
        "Content-Type": "application/json",
        "X-Super-Properties": SUPER_PROPERTIES,
        "X-Discord-Locale": "en-US",
        Origin: "https://discord.com",
        Referer: "https://discord.com/channels/@me",
    };

    const token = getAuthToken();
    if (token) headers.Authorization = token;

    if (p.discord && typeof p.discord.request === "function") {
        const res = await p.discord.request({
            method,
            url: endpoint,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
        return {
            ok: res.status >= 200 && res.status < 300,
            status: res.status,
            data: typeof res.body === "string" ? safeJson(res.body) : (res.data || res.body),
        };
    }

    const res = await fetchWithTimeout(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = typeof res.text === "function" ? await res.text() : "";
    return {
        ok: res.status >= 200 && res.status < 300,
        status: res.status,
        data: safeJson(text),
    };
}

async function serverRequest(method, apiPath, body = null) {
    const savedUrl = await storageGetWithLegacy(STORE_SERVER_URL, LEGACY_STORE_URL, DEFAULT_SERVER_URL);
    const urlCheck = normalizeServerUrl(savedUrl);
    if (!urlCheck.ok) throw new Error(urlCheck.error);

    const pw = String(await storageGetWithLegacy(STORE_SERVER_PW, LEGACY_STORE_PW, "") || "").trim();
    if (!pw) throw new Error("Chưa cài mật khẩu server. Dùng: /farm config <url> <mat_khau>");

    const res = await fetchWithTimeout(`${urlCheck.url}${apiPath}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            "X-Auth-Token": pw,
        },
        body: body !== null ? JSON.stringify(body) : undefined,
    });

    const text = typeof res.text === "function" ? await res.text() : "";
    const data = safeJson(text) || {};
    if (res.status < 200 || res.status >= 300) {
        throw new Error(data.error || `Server HTTP ${res.status}`);
    }
    return data;
}

function buildGameEvents(games) {
    const now = Date.now();
    const events = [];
    for (let i = 0; i < games.length; i++) {
        const g = games[i];
        const tsLaunch = now - (games.length - i) * 3000;
        events.push({
            type: "launch_game",
            properties: {
                client_track_timestamp: tsLaunch,
                client_send_timestamp: now,
                game: g.name,
                game_id: g.id,
                game_platform: "win32",
                executable: g.exe,
                distributor: null,
                is_launcher: false,
                os: "Windows",
                os_version: SUPER_PROPS_OBJ.os_version,
                browser: "Discord Client",
                release_channel: "stable",
                client_version: SUPER_PROPS_OBJ.client_version,
            },
        });
        events.push({
            type: "running_game_heartbeat",
            properties: {
                client_track_timestamp: tsLaunch + 1500,
                client_send_timestamp: now,
                game: g.name,
                game_id: g.id,
                game_platform: "win32",
                executable: g.exe,
                distributor: null,
                is_launcher: false,
                duration: 60,
                os: "Windows",
                os_version: SUPER_PROPS_OBJ.os_version,
                browser: "Discord Client",
                release_channel: "stable",
                client_version: SUPER_PROPS_OBJ.client_version,
            },
        });
    }
    return events;
}

class VarietyFarmer {
    constructor() {
        this.catalog = [];
        this.claimedSet = new Set();
        this.running = false;
        this.sessionCount = 0;
        this.batchSize = 10;
        this.batchDelayMs = 2000;
        this.retryDelayMs = 5000;
        this.maxConsecutiveErrors = 5;
        this.lastError = "";
        this._sleepTimer = null;
        this._sleepResolve = null;
    }

    _sleep(ms) {
        return new Promise(resolve => {
            this._sleepResolve = resolve;
            this._sleepTimer = setTimeout(() => {
                this._sleepTimer = null;
                this._sleepResolve = null;
                resolve();
            }, ms);
        });
    }

    _cancelSleep() {
        if (this._sleepTimer !== null) {
            clearTimeout(this._sleepTimer);
            this._sleepTimer = null;
        }
        if (this._sleepResolve) {
            const r = this._sleepResolve;
            this._sleepResolve = null;
            r();
        }
    }

    async init() {
        const saved = await storageGetWithLegacy(STORE_CLAIMED, LEGACY_STORE_CLAIMED, []);
        this.claimedSet = new Set(Array.isArray(saved) ? saved : []);
    }

    async save() {
        await storageSet(STORE_CLAIMED, Array.from(this.claimedSet));
    }

    async fetchCatalog() {
        if (this.catalog.length > 0) return this.catalog;
        const res = await discordRequest("GET", "/applications/detectable");
        if (!res.ok || !Array.isArray(res.data)) {
            throw new Error(`Không tải được kho game (HTTP ${res.status}).`);
        }
        const parsed = [];
        for (const app of res.data) {
            if (!app || !app.id || !app.name || !Array.isArray(app.executables)) continue;
            const winExe = app.executables.find(e => e && e.os === "win32" && !e.is_launcher)
                || app.executables.find(e => e && e.os === "win32");
            if (!winExe || !winExe.name) continue;
            parsed.push({ id: String(app.id), name: String(app.name), exe: String(winExe.name) });
        }
        this.catalog = parsed;
        return this.catalog;
    }

    async start(limit = 0) {
        if (this.running) {
            notify("BadgeFarmer đang chạy rồi.");
            return;
        }
        this.running = true;
        this.sessionCount = 0;
        this.lastError = "";
        notify("Đang tải kho game Windows từ Discord...");

        let games;
        try {
            games = await this.fetchCatalog();
        } catch (err) {
            this.running = false;
            this.lastError = err.message;
            notify(err.message);
            return;
        }

        if (!this.running) return;

        const queue = games.filter(g => !this.claimedSet.has(g.id));
        const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
        const target = safeLimit > 0 ? queue.slice(0, safeLimit) : queue;
        if (target.length === 0) {
            this.running = false;
            notify(`Đã claim hết ${this.claimedSet.size} game hiện có.`);
            return;
        }

        notify(`Bắt đầu farm ${target.length} game (đã lưu ${this.claimedSet.size}).`);
        const analyticsToken = getAnalyticsToken();
        let idx = 0;
        let consecutiveErrors = 0;

        while (this.running && idx < target.length) {
            const batch = target.slice(idx, idx + this.batchSize);
            const events = buildGameEvents(batch);
            const payload = analyticsToken ? { token: analyticsToken, events } : { events };

            try {
                const res = await discordRequest("POST", "/science", payload);
                if (res.status === 429) {
                    const retryAfter = res.data && Number(res.data.retry_after);
                    const wait = Number.isFinite(retryAfter) && retryAfter > 0
                        ? Math.ceil(retryAfter * 1000) + 1500
                        : 10000;
                    notify(`Giới hạn tốc độ (429), nghỉ ${Math.round(wait / 1000)}s...`);
                    await this._sleep(wait);
                    continue;
                }
                if (res.status === 401 || res.status === 403) {
                    this.running = false;
                    this.lastError = `HTTP ${res.status}`;
                    notify(`Dừng farm vì lỗi xác thực /science (HTTP ${res.status}).`);
                    return;
                }
                if (!res.ok) {
                    consecutiveErrors++;
                    this.lastError = `HTTP ${res.status}`;
                    if (consecutiveErrors >= this.maxConsecutiveErrors) {
                        this.running = false;
                        notify(`Dừng BadgeFarmer do lỗi liên tiếp ${consecutiveErrors} lần (${this.lastError}).`);
                        return;
                    }
                    notify(`Lỗi /science (${this.lastError}), thử lại (${consecutiveErrors}/${this.maxConsecutiveErrors})...`);
                    await this._sleep(this.retryDelayMs);
                    continue;
                }

                consecutiveErrors = 0;
                this.lastError = "";
                for (const g of batch) this.claimedSet.add(g.id);
                this.sessionCount += batch.length;
                idx += batch.length;
                await this.save();

                if (this.sessionCount % 100 === 0 || idx >= target.length) {
                    notify(`Variety: +${this.sessionCount} phiên này (Tổng ${this.claimedSet.size}/${this.catalog.length}).`);
                }
                if (idx < target.length && this.running) {
                    await this._sleep(this.batchDelayMs);
                }
            } catch (err) {
                consecutiveErrors++;
                this.lastError = err && err.message ? err.message : "Lỗi mạng";
                if (consecutiveErrors >= this.maxConsecutiveErrors) {
                    this.running = false;
                    notify(`Dừng BadgeFarmer do lỗi liên tiếp ${consecutiveErrors} lần (${this.lastError}).`);
                    return;
                }
                notify(`Lỗi mạng (${consecutiveErrors}/${this.maxConsecutiveErrors}): ${this.lastError}`);
                await this._sleep(this.retryDelayMs);
            }
        }

        const done = idx >= target.length;
        this.running = false;
        notify(done
            ? `Hoàn tất! Tổng ${this.claimedSet.size} game. Đợi 24-48h để Discord cập nhật badge.`
            : `Đã dừng farm. Tổng đã lưu: ${this.claimedSet.size} game.`);
    }

    stop() {
        const wasRunning = this.running;
        this.running = false;
        this._cancelSleep();
        if (wasRunning) notify("Đang dừng farm game...");
    }

    async reset() {
        this.claimedSet.clear();
        this.lastError = "";
        await this.save();
        notify("Đã xóa bộ nhớ tiến độ cục bộ.");
    }

    statusText() {
        const lines = [
            "[BadgeFarmer Variety]",
            `- Trạng thái: ${this.running ? "Đang chạy (+" + this.sessionCount + ")" : "Đang dừng"}`,
            `- Tổng đã claim: ${this.claimedSet.size} / ${this.catalog.length || "?"}`,
        ];
        if (this.lastError) lines.push(`- Lỗi gần nhất: ${this.lastError}`);
        return lines.join("\n");
    }
}

function getArg(args, name, index) {
    if (!args) return "";
    if (Array.isArray(args)) {
        const byName = args.find(a => a && a.name === name);
        if (byName && byName.value !== undefined) return String(byName.value).trim();
        if (args[index] && args[index].value !== undefined) return String(args[index].value).trim();
        return "";
    }
    return args[name] !== undefined ? String(args[name]).trim() : "";
}

function getBoolArg(args, name, index) {
    const raw = getArg(args, name, index);
    if (raw === "") return null;
    if (raw === "true" || raw === "1") return true;
    if (raw === "false" || raw === "0") return false;
    return null;
}

const farmer = new VarietyFarmer();
const unregisters = [];

async function handleFarmCommand(args) {
    const action = getArg(args, "action", 0).toLowerCase();
    const arg1 = getArg(args, "arg1", 1);
    const arg2 = getArg(args, "arg2", 2);
    const arg3 = getArg(args, "arg3", 3);
    const arg4 = getArg(args, "arg4", 4);
    const farmGameTimeOpt = getBoolArg(args, "farm_game_time", 5);

    try {
        if (action === "config") {
            if (!arg1) {
                return { content: "Cú pháp: /farm config <url> <mat_khau> (hoặc /farm config <mat_khau> nếu đã lưu URL)" };
            }

            if (arg2) {
                const urlCheck = normalizeServerUrl(arg1);
                if (!urlCheck.ok) {
                    return { content: `URL không hợp lệ: ${urlCheck.error}` };
                }
                await storageSet(STORE_SERVER_URL, urlCheck.url);
                await storageSet(STORE_SERVER_PW, arg2);
                try {
                    const d = await serverRequest("GET", "/api/status");
                    const note = urlCheck.autoPrepended ? ` (tự chuẩn hóa -> ${urlCheck.url})` : "";
                    const msg = `Kết nối server OK (${(d.accounts || []).length} acc)${note}.`;
                    notify(msg);
                    return { content: msg };
                } catch (err) {
                    const msg = `Đã lưu cấu hình (${urlCheck.url}) nhưng chưa kết nối được: ${err.message}`;
                    notify(msg);
                    return { content: msg };
                }
            }

            // Single argument: only allowed when a valid server URL is already saved.
            if (looksLikeUrlCandidate(arg1)) {
                return { content: "Thiếu mật khẩu! Cú pháp: /farm config <url> <mat_khau>" };
            }
            const savedUrl = await storageGetWithLegacy(STORE_SERVER_URL, LEGACY_STORE_URL, DEFAULT_SERVER_URL);
            const urlCheck = normalizeServerUrl(savedUrl);
            if (!urlCheck.ok) {
                return { content: "Chưa cấu hình URL server. Dùng: /farm config <url> <mat_khau>" };
            }
            await storageSet(STORE_SERVER_PW, arg1);
            const d = await serverRequest("GET", "/api/status");
            const msg = `Kết nối server OK (${(d.accounts || []).length} acc).`;
            notify(msg);
            return { content: msg };
        }

        if (action === "status") {
            const d = await serverRequest("GET", "/api/status");
            const accs = Array.isArray(d.accounts) ? d.accounts : [];
            const list = accs.map(a => {
                const st = a.paused ? "PAUSE" : (a.authFailed ? "LỖI TOKEN" : (a.inVoice ? (a.streaming ? "Voice+LIVE" : "Voice") : "Chờ"));
                return `- ${a.name} (${a.username ? "@" + a.username : "?"}): ${st} | ${a.activity || ""}`;
            });
            const out = [`[Voice Farm: ${list.length} acc${d.platform ? " · " + d.platform : ""}]`, ...list].join("\n");
            notify(`Voice Farm: ${list.length} acc`);
            return { content: out };
        }

        if (action === "push") {
            const token = getAuthToken();
            if (!token) return { content: "Không lấy được token tài khoản hiện tại trên Sunbird." };

            const guildCheck = validateSnowflake(arg2, "Guild ID");
            if (!guildCheck.ok) return { content: guildCheck.error };
            const channelCheck = validateSnowflake(arg3, "Channel ID");
            if (!channelCheck.ok) return { content: channelCheck.error };
            const proxyCheck = validateProxyUrl(arg4);
            if (!proxyCheck.ok) return { content: proxyCheck.error };

            let name = arg1;
            if (!name) {
                const me = await discordRequest("GET", "/users/@me");
                name = (me.ok && me.data && me.data.username) ? me.data.username : `Acc${Date.now().toString().slice(-3)}`;
            }

            const payload = { name, token };
            if (guildCheck.value) payload.guildId = guildCheck.value;
            if (channelCheck.value) payload.channelId = channelCheck.value;
            if (proxyCheck.value) payload.proxy = proxyCheck.value;
            if (farmGameTimeOpt !== null) payload.farmGameTime = farmGameTimeOpt;

            const r = await serverRequest("POST", "/api/account/upsert", payload);
            const msg = r.message || `Đã đẩy ${name} lên server.`;
            notify(msg);
            return { content: msg };
        }

        if (action === "pause") {
            if (!arg1) return { content: "Cú pháp: /farm pause <TenAcc> [SoPhut]" };
            const mins = arg2 ? Number(arg2) : 0;
            if (!Number.isFinite(mins) || mins < 0) {
                return { content: "Số phút phải là số >= 0 (0 = tạm ngắt đến khi bật lại)." };
            }
            const r = await serverRequest("POST", "/api/account/pause", {
                name: arg1,
                minutes: Math.floor(mins),
            });
            const msg = r.message || `Đã tạm ngắt ${arg1}.`;
            notify(msg);
            return { content: msg };
        }

        if (action === "resume") {
            const r = await serverRequest("POST", "/api/account/resume", arg1 ? { name: arg1 } : {});
            const msg = r.message || "Đã cho tài khoản quay lại.";
            notify(msg);
            return { content: msg };
        }

        if (action === "rejoin") {
            const r = await serverRequest("POST", "/api/account/rejoin", arg1 ? { name: arg1 } : {});
            const msg = r.message || (arg1 ? `Đã yêu cầu ${arg1} vào lại voice.` : "Đã yêu cầu toàn bộ tài khoản vào lại voice.");
            notify(msg);
            return { content: msg };
        }

        if (action === "check") {
            const r = await serverRequest("POST", "/api/account/check", arg1 ? { name: arg1 } : {});
            const msg = r.message || (arg1 ? `Đã kiểm tra ${arg1}.` : "Đã kiểm tra toàn bộ tài khoản.");
            notify(msg);
            return { content: msg };
        }

        if (action === "watch") {
            if (!arg1) return { content: "Cú pháp: /farm watch <UserID|off>" };
            const off = arg1.toLowerCase() === "off";
            if (!off) {
                const uidCheck = validateSnowflake(arg1, "User ID");
                if (!uidCheck.ok) return { content: uidCheck.error };
            }
            const r = await serverRequest("POST", "/api/watch", off
                ? { enabled: false }
                : { enabled: true, userId: arg1, follow: true });
            const msg = r.message || (off ? "Đã tắt xem stream." : `Đã bật xem stream cho ${arg1}.`);
            notify(msg);
            return { content: msg };
        }

        if (action === "roll") {
            const r = await serverRequest("POST", "/api/roll", {});
            const msg = r.message || "Đã đổi game cho toàn bộ tài khoản.";
            notify(msg);
            return { content: msg };
        }

        return {
            content: "Lệnh: config | status | push [Ten] [GuildID] [ChannelID] [Proxy] | pause <Ten> [Phut] | resume [Ten] | rejoin [Ten] | check [Ten] | watch <UserID|off> | roll",
        };
    } catch (err) {
        notify(err.message);
        return { content: `Lỗi server: ${err.message}` };
    }
}

const FARM_OPTIONS = [
    { name: "action", description: "config | status | push | pause | resume | rejoin | check | watch | roll", type: 3, required: true },
    { name: "arg1", description: "URL / Tên acc / UserID / Mật khẩu", type: 3, required: false },
    { name: "arg2", description: "Mật khẩu / Số phút / GuildID", type: 3, required: false },
    { name: "arg3", description: "ChannelID (khi dùng push)", type: 3, required: false },
    { name: "arg4", description: "Proxy URL (tuỳ chọn, khi dùng push)", type: 3, required: false },
    { name: "farm_game_time", description: "Bật farm giờ chơi khi push", type: 5, required: false },
];

function registerCommands() {
    const p = px();
    if (!p.commands || typeof p.commands.register !== "function") return;

    const u1 = p.commands.register({
        name: "badgefarm",
        description: "Farm vô hạn Game Variety trên Sunbird Mobile",
        options: [
            { name: "action", description: "start | stop | status | reset", type: 3, required: true },
            { name: "amount", description: "Số game (bỏ trống = vô hạn)", type: 4, required: false },
        ],
        execute(args) {
            const action = getArg(args, "action", 0).toLowerCase();
            const rawAmount = Number(getArg(args, "amount", 1));
            const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.floor(rawAmount) : 0;
            if (action === "start" || action === "unlimited") {
                farmer.start(amount);
                return { content: amount > 0 ? `Bắt đầu farm ${amount} game.` : "Bắt đầu farm vô hạn toàn bộ kho game." };
            }
            if (action === "stop") {
                farmer.stop();
                return { content: "Đã dừng farm Game Variety." };
            }
            if (action === "reset") {
                farmer.reset();
                return { content: "Đã reset danh sách game đã lưu." };
            }
            return { content: farmer.statusText() };
        },
    });
    if (typeof u1 === "function") unregisters.push(u1);

    const u2 = p.commands.register({
        name: "farm",
        description: "Điều khiển server Discord Voice Farm từ xa",
        options: FARM_OPTIONS,
        execute: handleFarmCommand,
    });
    if (typeof u2 === "function") unregisters.push(u2);

    // Backwards-compatible alias pointing to the same handler.
    const u3 = p.commands.register({
        name: "spaceify",
        description: "Alias cũ của /farm — điều khiển server Voice Farm từ xa",
        options: FARM_OPTIONS,
        execute: handleFarmCommand,
    });
    if (typeof u3 === "function") unregisters.push(u3);
}

export default {
    id: PLUGIN_ID,
    name: "Voice Farm Commander + BadgeFarmer",
    version: "2.1.0",
    description: "Điều khiển server Discord Voice Farm từ xa và farm Game Variety trên Sunbird Mobile.",
    author: "Discord Voice Farm",

    async start() {
        await farmer.init();
        registerCommands();
        notify("Voice Farm Commander v2.1 đã bật. Dùng /farm config <url> <mat_khau> để kết nối.");
    },

    stop() {
        farmer.stop();
        while (unregisters.length > 0) {
            const fn = unregisters.pop();
            try { fn(); } catch (_) { }
        }
    },
};
