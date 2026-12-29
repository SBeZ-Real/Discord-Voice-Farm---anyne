"use strict";

const fs = require("fs");
const { GAMES_CACHE_FILE, CATALOG_TTL_MS, SUPER_PROPS_OBJ } = require("./constants");
const { discordApi } = require("./discord-api");
const { atomicWriteFile } = require("./config");
const { sleep } = require("./utils");

function parseDetectableApps(rawApps) {
    if (!Array.isArray(rawApps)) return [];
    const parsed = [];
    for (const app of rawApps) {
        if (!app || !app.id || !app.name || !Array.isArray(app.executables)) continue;
        const winExe = app.executables.find(e => e && e.os === "win32" && !e.is_launcher)
            || app.executables.find(e => e && e.os === "win32");
        if (!winExe || !winExe.name) continue;
        parsed.push({
            id: String(app.id),
            name: String(app.name),
            exe: String(winExe.name),
        });
    }
    return parsed;
}

function pickRandomGames(catalog, count, excludeIds = new Set()) {
    if (!Array.isArray(catalog) || catalog.length === 0) return [];
    const pool = catalog.filter(g => !excludeIds.has(g.id));
    const source = pool.length >= count ? pool : catalog;
    const picked = [];
    const used = new Set();
    const limit = Math.min(Math.max(0, count), source.length);
    while (picked.length < limit) {
        const idx = Math.floor(Math.random() * source.length);
        if (!used.has(idx)) {
            used.add(idx);
            picked.push(source[idx]);
        }
    }
    return picked;
}

function buildScienceGameEvents(games, includeLaunch) {
    const now = Date.now();
    const events = [];
    for (let i = 0; i < games.length; i++) {
        const g = games[i];
        const tsBase = now - (games.length - i) * 1500;
        if (includeLaunch) {
            events.push({
                type: "launch_game",
                properties: {
                    client_track_timestamp: tsBase,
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
        }
        events.push({
            type: "running_game_heartbeat",
            properties: {
                client_track_timestamp: includeLaunch ? tsBase + 800 : tsBase,
                client_send_timestamp: now,
                game: g.name,
                game_id: g.id,
                game_platform: "win32",
                executable: g.exe,
                distributor: null,
                is_launcher: false,
                duration: 300,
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

class GameCatalog {
    constructor(options = {}) {
        this.cacheFile = options.cacheFile || GAMES_CACHE_FILE;
        this.onLog = typeof options.onLog === "function" ? options.onLog : () => {};
        this.api = options.api || discordApi;
        this.ttlMs = Number(options.ttlMs) || CATALOG_TTL_MS;
        this.games = [];
        this.loadingPromise = null;
        this.cooldownUntil = 0;
    }

    get size() {
        return this.games.length;
    }

    getGames() {
        return this.games;
    }

    pickRandom(count, excludeIds = new Set()) {
        return pickRandomGames(this.games, count, excludeIds);
    }

    readCache(allowStale = false) {
        try {
            if (!fs.existsSync(this.cacheFile)) return null;
            const cached = JSON.parse(fs.readFileSync(this.cacheFile, "utf8"));
            if (!cached || !Array.isArray(cached.games) || cached.games.length === 0) return null;
            const isFresh = (Date.now() - (Number(cached.updatedAt) || 0)) < this.ttlMs;
            if (isFresh || allowStale) return cached.games;
        } catch (_) { }
        return null;
    }

    writeCache(games) {
        try {
            atomicWriteFile(this.cacheFile, JSON.stringify({ updatedAt: Date.now(), games }));
        } catch (err) {
            this.onLog("SYS", `Không lưu được cache game: ${err.message}`);
        }
    }

    async load(token = null, proxy = "") {
        if (this.games.length > 0) return this.games;
        if (this.loadingPromise) return this.loadingPromise;

        this.loadingPromise = (async () => {
            const fresh = this.readCache(false);
            if (fresh) {
                this.games = fresh;
                return this.games;
            }

            if (Date.now() < this.cooldownUntil) {
                const stale = this.readCache(true);
                if (stale) this.games = stale;
                return this.games;
            }

            const reqOpts = proxy ? { proxy } : {};
            let res = await this.api("GET", "/applications/detectable", token || null, null, true, reqOpts);

            if (res && res.status === 429) {
                const waitMs = Number(res.retryAfterMs) || 5000;
                this.cooldownUntil = Date.now() + waitMs;
                this.onLog("SYS", `Kho game bị rate-limit (429), chờ ${Math.ceil(waitMs / 1000)}s.`);
                if (waitMs <= 10000) {
                    await sleep(waitMs);
                    res = await this.api("GET", "/applications/detectable", token || null, null, true, reqOpts);
                }
            }

            if (res && res.ok && Array.isArray(res.data)) {
                const parsed = parseDetectableApps(res.data);
                if (parsed.length > 0) {
                    this.games = parsed;
                    this.cooldownUntil = 0;
                    this.writeCache(parsed);
                    return this.games;
                }
            }

            const stale = this.readCache(true);
            if (stale) {
                this.games = stale;
                this.onLog("SYS", `Dùng tạm cache game cũ (${stale.length} game).`);
                return this.games;
            }

            const status = res ? res.status : 0;
            this.onLog("SYS", `Không tải được kho game (HTTP ${status}).`);
            return this.games;
        })();

        try {
            return await this.loadingPromise;
        } finally {
            this.loadingPromise = null;
        }
    }
}

module.exports = {
    GameCatalog,
    parseDetectableApps,
    pickRandomGames,
    buildScienceGameEvents,
};
