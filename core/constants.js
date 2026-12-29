"use strict";

const path = require("path");

const VERSION = "2.1.0";
const DEFAULT_PASSWORD = "doi_mat_khau_cua_ban";
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 25885;
const GATEWAY_URL = "wss://gateway.discord.gg/?v=9&encoding=json";

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ACCOUNTS_FILE = path.join(PROJECT_ROOT, "accounts.json");
const BACKUP_FILE = path.join(PROJECT_ROOT, "accounts.bak.json");
const GAMES_CACHE_FILE = path.join(PROJECT_ROOT, "games_cache.json");
const FARM_STATE_FILE = path.join(PROJECT_ROOT, "farm_state.json");

const SUPER_PROPS_OBJ = {
    os: "Windows",
    browser: "Discord Client",
    release_channel: "stable",
    client_version: "1.0.9175",
    os_version: "10.0.19045",
    os_arch: "x64",
    app_arch: "x64",
    system_locale: "vi",
    browser_user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9175 Chrome/128.0.6613.186 Electron/32.2.7 Safari/537.36",
    browser_version: "32.2.7",
    client_build_number: 356000,
    native_build_number: 56000,
    client_event_source: null,
};

const SUPER_PROPERTIES = Buffer.from(JSON.stringify(SUPER_PROPS_OBJ), "utf8").toString("base64");

const ALLOWED_STATUSES = ["online", "idle", "dnd", "invisible"];

const DEFAULT_CONFIG = {
    web: {
        enabled: true,
        host: DEFAULT_HOST,
        port: DEFAULT_PORT,
        password: DEFAULT_PASSWORD,
    },
    watch: {
        enabled: false,
        userId: "",
        follow: true,
    },
    deadChat: {
        enabled: false,
        channelId: "",
        intervalMinutes: 30,
        message: "Sever Dead chat rồi à",
        staggerMs: 350,
        ignoreBots: true,
    },
    defaults: {
        guildId: "ID_SERVER_DISCORD",
        channelId: "ID_KENH_VOICE",
        selfMute: true,
        selfDeaf: true,
        selfVideo: false,
        stream: true,
        status: "online",
        farmGameTime: true,
        gameSlots: 3,
        rotateGameHours: 6,
    },
    accounts: [],
};

const MAX_LOGS = 200;
const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const MAX_JSON_BODY_BYTES = 1024 * 1024;
const API_TIMEOUT_MS = 15000;
const CONNECT_TIMEOUT_MS = 20000;
const SCIENCE_BEAT_MS = 5 * 60 * 1000;
const SCIENCE_JITTER_MS = 15000;
const STREAM_DELETE_MAX_RETRIES = 3;
const STREAM_DELETE_WINDOW_MS = 2 * 60 * 1000;
const STREAM_DELETE_BACKOFF_MS = 5 * 60 * 1000;
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

const AUTH_MAX_FAILS = 8;
const AUTH_LOCKOUT_MS = 60 * 1000;

module.exports = {
    VERSION,
    DEFAULT_PASSWORD,
    DEFAULT_HOST,
    DEFAULT_PORT,
    GATEWAY_URL,
    PROJECT_ROOT,
    ACCOUNTS_FILE,
    BACKUP_FILE,
    GAMES_CACHE_FILE,
    FARM_STATE_FILE,
    SUPER_PROPS_OBJ,
    SUPER_PROPERTIES,
    ALLOWED_STATUSES,
    DEFAULT_CONFIG,
    MAX_LOGS,
    MAX_RESPONSE_BYTES,
    MAX_JSON_BODY_BYTES,
    API_TIMEOUT_MS,
    CONNECT_TIMEOUT_MS,
    SCIENCE_BEAT_MS,
    SCIENCE_JITTER_MS,
    STREAM_DELETE_MAX_RETRIES,
    STREAM_DELETE_WINDOW_MS,
    STREAM_DELETE_BACKOFF_MS,
    CATALOG_TTL_MS,
    AUTH_MAX_FAILS,
    AUTH_LOCKOUT_MS,
};
