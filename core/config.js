"use strict";

const fs = require("fs");
const path = require("path");
const {
    ACCOUNTS_FILE,
    BACKUP_FILE,
    FARM_STATE_FILE,
    DEFAULT_CONFIG,
    DEFAULT_PASSWORD,
    DEFAULT_HOST,
    DEFAULT_PORT,
} = require("./constants");
const {
    extractSnowflake,
    cleanToken,
    normalizeStatus,
    validateProxyUrl,
} = require("./utils");

function atomicWriteFile(filePath, content) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
    try {
        fs.writeFileSync(tmpPath, content, "utf8");
        fs.renameSync(tmpPath, filePath);
    } catch (err) {
        try {
            if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch (_) { }
        throw err;
    }
}

function cloneDefaultConfig(options = {}) {
    const cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    if (options.defaultHost) cfg.web.host = String(options.defaultHost);
    if (options.defaultPort) {
        const p = Number(options.defaultPort);
        if (Number.isInteger(p) && p >= 1 && p <= 65535) cfg.web.port = p;
    }
    return cfg;
}

function ensureAccountsFile(filePath = ACCOUNTS_FILE, options = {}) {
    if (!fs.existsSync(filePath)) {
        const cfg = cloneDefaultConfig(options);
        const text = JSON.stringify(cfg, null, 2);
        atomicWriteFile(filePath, text);
        if (typeof options.onLog === "function") {
            options.onLog("SYS", "Đã tạo accounts.json mẫu.");
        }
        return text;
    }
    return null;
}

function normalizeFullConfig(parsed, options = {}) {
    const src = parsed && typeof parsed === "object" ? parsed : {};
    const defaultHost = options.defaultHost ? String(options.defaultHost) : DEFAULT_HOST;
    const defaultPort = Number(options.defaultPort) || DEFAULT_PORT;

    const webRaw = src.web && typeof src.web === "object" ? src.web : {};
    const rawPort = Number(webRaw.port);
    const web = {
        ...DEFAULT_CONFIG.web,
        ...webRaw,
        enabled: webRaw.enabled !== false,
        host: webRaw.host !== undefined && String(webRaw.host).trim() !== ""
            ? String(webRaw.host).trim()
            : defaultHost,
        port: Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : defaultPort,
        password: String(webRaw.password || DEFAULT_PASSWORD).trim() || DEFAULT_PASSWORD,
    };

    const watchRaw = src.watch && typeof src.watch === "object" ? src.watch : {};
    const watch = {
        ...DEFAULT_CONFIG.watch,
        ...watchRaw,
        enabled: Boolean(watchRaw.enabled),
        userId: extractSnowflake(watchRaw.userId),
        follow: watchRaw.follow !== false,
    };

    const dcRaw = src.deadChat && typeof src.deadChat === "object" ? src.deadChat : {};
    const deadChat = {
        ...DEFAULT_CONFIG.deadChat,
        ...dcRaw,
        enabled: Boolean(dcRaw.enabled),
        channelId: extractSnowflake(dcRaw.channelId),
        intervalMinutes: Math.max(1, Math.min(1440, Number(dcRaw.intervalMinutes) || 30)),
        message: String(dcRaw.message || "Sever Dead chat rồi à").trim() || "Sever Dead chat rồi à",
        staggerMs: Math.max(100, Math.min(5000, Number(dcRaw.staggerMs) || 350)),
        ignoreBots: dcRaw.ignoreBots !== false,
    };

    const defRaw = src.defaults && typeof src.defaults === "object" ? src.defaults : {};
    const defaults = {
        ...DEFAULT_CONFIG.defaults,
        ...defRaw,
        guildId: defRaw.guildId !== undefined ? String(defRaw.guildId).trim() : DEFAULT_CONFIG.defaults.guildId,
        channelId: defRaw.channelId !== undefined ? String(defRaw.channelId).trim() : DEFAULT_CONFIG.defaults.channelId,
        selfMute: defRaw.selfMute !== undefined ? Boolean(defRaw.selfMute) : DEFAULT_CONFIG.defaults.selfMute,
        selfDeaf: defRaw.selfDeaf !== undefined ? Boolean(defRaw.selfDeaf) : DEFAULT_CONFIG.defaults.selfDeaf,
        selfVideo: defRaw.selfVideo !== undefined ? Boolean(defRaw.selfVideo) : DEFAULT_CONFIG.defaults.selfVideo,
        stream: defRaw.stream !== undefined ? Boolean(defRaw.stream) : DEFAULT_CONFIG.defaults.stream,
        status: normalizeStatus(defRaw.status),
        farmGameTime: defRaw.farmGameTime !== undefined ? Boolean(defRaw.farmGameTime) : DEFAULT_CONFIG.defaults.farmGameTime,
        gameSlots: Math.max(1, Math.min(5, Math.floor(Number(defRaw.gameSlots) || 3))),
        rotateGameHours: Math.max(1, Number(defRaw.rotateGameHours) || 6),
    };

    const accounts = Array.isArray(src.accounts) ? src.accounts.filter(a => a && typeof a === "object") : [];

    return { web, watch, deadChat, defaults, accounts };
}

function loadConfig(filePath = ACCOUNTS_FILE, options = {}) {
    const backupPath = options.backupFile || (filePath === ACCOUNTS_FILE ? BACKUP_FILE : `${filePath}.bak`);
    const onLog = typeof options.onLog === "function" ? options.onLog : () => {};

    ensureAccountsFile(filePath, options);

    try {
        const raw = fs.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(raw);
        if (typeof options.onRaw === "function") options.onRaw(raw);
        return normalizeFullConfig(parsed, options);
    } catch (err) {
        onLog("SYS", `Lỗi đọc/JSON ${path.basename(filePath)}: ${err.message}`);
        if (fs.existsSync(backupPath)) {
            try {
                const bakRaw = fs.readFileSync(backupPath, "utf8");
                const bakParsed = JSON.parse(bakRaw);
                onLog("SYS", `Đã tự khôi phục cấu hình từ backup (${path.basename(backupPath)}).`);
                if (typeof options.onRaw === "function") options.onRaw(bakRaw);
                return normalizeFullConfig(bakParsed, options);
            } catch (bakErr) {
                onLog("SYS", `Backup cũng lỗi JSON: ${bakErr.message}`);
            }
        }
        return null;
    }
}

function saveConfig(config, filePath = ACCOUNTS_FILE, options = {}) {
    const backupPath = options.backupFile || (filePath === ACCOUNTS_FILE ? BACKUP_FILE : `${filePath}.bak`);
    try {
        if (fs.existsSync(filePath)) {
            const current = fs.readFileSync(filePath, "utf8");
            JSON.parse(current);
            atomicWriteFile(backupPath, current);
        }
    } catch (_) { }

    const text = JSON.stringify(config, null, 2);
    atomicWriteFile(filePath, text);
    if (typeof options.onRaw === "function") options.onRaw(text);
    return text;
}

function normalizeAccount(rawAcc, defaults = DEFAULT_CONFIG.defaults, index = 0) {
    const src = rawAcc && typeof rawAcc === "object" ? rawAcc : {};
    const defs = defaults && typeof defaults === "object" ? defaults : DEFAULT_CONFIG.defaults;

    const farmGameTime = src.farmGameTime !== undefined
        ? Boolean(src.farmGameTime)
        : (defs.farmGameTime !== undefined ? Boolean(defs.farmGameTime) : true);

    const rawProxy = src.proxy !== undefined && src.proxy !== null ? String(src.proxy).trim() : "";
    const proxyCheck = validateProxyUrl(rawProxy);

    const rawGuild = src.guildId !== undefined && String(src.guildId).trim() !== "" ? src.guildId : defs.guildId;
    const rawChannel = src.channelId !== undefined && String(src.channelId).trim() !== "" ? src.channelId : defs.channelId;

    return {
        name: String(src.name || `Acc${index + 1}`).trim() || `Acc${index + 1}`,
        token: cleanToken(src.token),
        guildId: extractSnowflake(rawGuild),
        channelId: extractSnowflake(rawChannel),
        selfMute: src.selfMute !== undefined ? Boolean(src.selfMute) : Boolean(defs.selfMute),
        selfDeaf: src.selfDeaf !== undefined ? Boolean(src.selfDeaf) : Boolean(defs.selfDeaf),
        selfVideo: src.selfVideo !== undefined ? Boolean(src.selfVideo) : Boolean(defs.selfVideo),
        stream: src.stream !== undefined ? Boolean(src.stream) : Boolean(defs.stream),
        status: normalizeStatus(src.status || defs.status),
        farmGameTime,
        gameSlots: Math.max(1, Math.min(5, Math.floor(Number(src.gameSlots ?? defs.gameSlots ?? 3) || 3))),
        rotateGameHours: Math.max(1, Number(src.rotateGameHours ?? defs.rotateGameHours ?? 6) || 6),
        proxy: proxyCheck.ok ? proxyCheck.normalized : "",
        proxyMasked: proxyCheck.masked,
        proxyError: proxyCheck.ok ? null : proxyCheck.error,
    };
}

function emptyFarmState() {
    return { version: 1, updatedAt: 0, accounts: {} };
}

function loadFarmState(stateFile = FARM_STATE_FILE) {
    try {
        if (!fs.existsSync(stateFile)) return emptyFarmState();
        const raw = fs.readFileSync(stateFile, "utf8");
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || typeof parsed.accounts !== "object" || !parsed.accounts) {
            return emptyFarmState();
        }
        const accounts = {};
        for (const [key, val] of Object.entries(parsed.accounts)) {
            if (!val || typeof val !== "object") continue;
            const claimedIds = Array.isArray(val.claimedIds)
                ? val.claimedIds.map(String).filter(Boolean).slice(-5000)
                : [];
            const farmMinutes = Math.max(0, Number(val.farmMinutes) || 0);
            accounts[key] = { claimedIds, farmMinutes };
        }
        return {
            version: 1,
            updatedAt: Number(parsed.updatedAt) || 0,
            accounts,
        };
    } catch (_) {
        return emptyFarmState();
    }
}

function saveFarmState(state, stateFile = FARM_STATE_FILE) {
    const clean = {
        version: 1,
        updatedAt: Date.now(),
        accounts: {},
    };
    const src = state && state.accounts && typeof state.accounts === "object" ? state.accounts : {};
    for (const [key, val] of Object.entries(src)) {
        if (!val || typeof val !== "object") continue;
        clean.accounts[key] = {
            claimedIds: Array.isArray(val.claimedIds) ? [...new Set(val.claimedIds.map(String).filter(Boolean))].slice(-5000) : [],
            farmMinutes: Math.max(0, Number(val.farmMinutes) || 0),
        };
    }
    atomicWriteFile(stateFile, JSON.stringify(clean, null, 2));
    return clean;
}

function createAccountsWatcher(filePath, getLastContent, onChange, intervalMs = 2000) {
    let closed = false;
    const listener = (curr, prev) => {
        if (closed) return;
        if (curr.mtimeMs === prev.mtimeMs && curr.size === prev.size) return;
        let raw;
        try {
            raw = fs.readFileSync(filePath, "utf8");
        } catch (_) {
            return;
        }
        if (typeof getLastContent === "function" && raw === getLastContent()) return;
        if (typeof onChange === "function") onChange(raw);
    };

    try {
        fs.watchFile(filePath, { interval: intervalMs }, listener);
    } catch (_) { }

    return {
        close() {
            if (closed) return;
            closed = true;
            try { fs.unwatchFile(filePath, listener); } catch (_) { }
        },
    };
}

module.exports = {
    atomicWriteFile,
    ensureAccountsFile,
    normalizeFullConfig,
    loadConfig,
    saveConfig,
    normalizeAccount,
    loadFarmState,
    saveFarmState,
    createAccountsWatcher,
};
