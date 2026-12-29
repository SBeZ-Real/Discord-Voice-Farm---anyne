"use strict";

const fs = require("fs");
const path = require("path");
const {
    VERSION,
    DEFAULT_PASSWORD,
    DEFAULT_HOST,
    DEFAULT_PORT,
    ACCOUNTS_FILE,
    BACKUP_FILE,
    GAMES_CACHE_FILE,
    FARM_STATE_FILE,
    MAX_LOGS,
} = require("./constants");
const {
    extractSnowflake,
    cleanToken,
    maskToken,
    isTokenFormatValid,
    safeCompare,
    generateSetupCode,
    isPublicBindHost,
    normalizeStatus,
    normalizeAccountKey,
    formatTime,
    validateProxyUrl,
    maskProxyUrl,
    sleep,
} = require("./utils");
const { testProxyReachability } = require("./proxy");
const { discordApi: defaultDiscordApi } = require("./discord-api");
const {
    normalizeFullConfig,
    loadConfig,
    saveConfig,
    normalizeAccount,
    loadFarmState,
    saveFarmState,
    createAccountsWatcher,
} = require("./config");
const { GameCatalog } = require("./game-catalog");
const { VoiceStreamClient } = require("./client");
const { createWebServer } = require("./web-server");

class FarmManager {
    constructor(options = {}) {
        this.options = options;
        this.platform = String(options.platform || "node");
        this.defaultHost = String(options.defaultHost || DEFAULT_HOST);
        this.defaultPort = Number(options.defaultPort) || DEFAULT_PORT;
        this.plainLogs = Boolean(options.plainLogs);
        this.enableWebOption = options.enableWeb;
        this.logFile = options.logFile || null;
        this.onLogCallback = typeof options.onLog === "function" ? options.onLog : null;
        this.silentConsole = Boolean(options.silentConsole);

        this.accountsFile = options.accountsFile || ACCOUNTS_FILE;
        this.backupFile = options.backupFile || (this.accountsFile === ACCOUNTS_FILE ? BACKUP_FILE : `${this.accountsFile}.bak`);
        this.gamesCacheFile = options.gamesCacheFile || (this.accountsFile === ACCOUNTS_FILE ? GAMES_CACHE_FILE : path.join(path.dirname(this.accountsFile), "games_cache.json"));
        this.farmStateFile = options.farmStateFile || (this.accountsFile === ACCOUNTS_FILE ? FARM_STATE_FILE : path.join(path.dirname(this.accountsFile), "farm_state.json"));

        this.api = options.discordApi || defaultDiscordApi;
        this.WebSocketImpl = options.WebSocketImpl;
        this.gatewayUrl = options.gatewayUrl;
        this.startDelayMs = options.startDelayMs !== undefined ? Number(options.startDelayMs) : 2000;
        this.watchIntervalMs = options.watchIntervalMs !== undefined ? Number(options.watchIntervalMs) : 2000;
        this.bindHostOverride = options.host || options.bindHost || "";
        this.bindPortOverride = Number(options.port || options.bindPort || 0) || 0;

        this.startedAt = Date.now();
        this.globalConfig = normalizeFullConfig({}, { defaultHost: this.defaultHost, defaultPort: this.defaultPort });
        this.lastFileContent = null;
        this.syncInProgress = false;
        this.syncQueuedReason = null;
        this.shuttingDown = false;
        this.setupCode = null;

        this.clientsMap = new Map();
        this.voiceStatesMap = new Map();
        this.seenMessageIds = new Set();
        this.resolvedChannelGuilds = new Map();
        this.recentLogs = [];

        this.stats = {
            messagesSeen: 0,
            deadChatRounds: 0,
        };

        this.deadChatState = {
            lastActivityAt: Date.now(),
            lastSentAt: 0,
            nextRetryAt: 0,
            sending: false,
        };

        this.farmState = { version: 1, updatedAt: 0, accounts: {} };
        this.farmStateSaveTimer = null;
        this.deadChatTicker = null;
        this.watcher = null;
        this.webServer = null;
        this.activeBind = { host: this.defaultHost, port: this.defaultPort, enabled: this.enableWebOption !== false };

        this.gameCatalog = new GameCatalog({
            cacheFile: this.gamesCacheFile,
            onLog: (tag, msg) => this.log(tag, msg),
            api: this.api,
        });
    }

    redactSecrets(text) {
        let out = String(text || "");
        const pw = this.globalConfig && this.globalConfig.web ? this.globalConfig.web.password : "";
        if (pw && pw !== DEFAULT_PASSWORD && pw.length >= 6 && out.includes(pw)) {
            out = out.split(pw).join("[REDACTED]");
        }
        if (this.setupCode && out.includes(this.setupCode)) {
            out = out.split(this.setupCode).join("[SETUP_CODE]");
        }
        for (const c of this.clientsMap.values()) {
            if (c.acc.token && c.acc.token.length >= 12 && out.includes(c.acc.token)) {
                out = out.split(c.acc.token).join(maskToken(c.acc.token));
            }
            if (c.acc.proxy && c.acc.proxy.includes("@") && out.includes(c.acc.proxy)) {
                out = out.split(c.acc.proxy).join(maskProxyUrl(c.acc.proxy));
            }
        }
        return out;
    }

    log(tag, msg) {
        const ts = formatTime();
        const safeTag = String(tag || "SYS");
        const safeMsg = this.redactSecrets(msg);
        const line = `[${ts}] [${safeTag}] ${safeMsg}`;

        if (!this.silentConsole) {
            console.log(line);
        }
        if (this.logFile) {
            try {
                fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
                fs.appendFileSync(this.logFile, line + "\n", "utf8");
            } catch (_) { }
        }

        const entry = { ts, tag: safeTag, msg: safeMsg };
        this.recentLogs.push(entry);
        if (this.recentLogs.length > MAX_LOGS) this.recentLogs.shift();
        if (this.onLogCallback) {
            try { this.onLogCallback(entry); } catch (_) { }
        }
    }

    getEffectiveWebBind(cfg = this.globalConfig) {
        const webCfg = (cfg && cfg.web) || {};
        const enabled = this.enableWebOption !== undefined ? Boolean(this.enableWebOption) : (webCfg.enabled !== false);
        const host = String(
            this.bindHostOverride
            || process.env.WEB_HOST
            || webCfg.host
            || this.defaultHost
            || DEFAULT_HOST
        ).trim();
        const envPort = Number(process.env.SERVER_PORT || process.env.PORT || 0);
        const port = Number(
            this.bindPortOverride
            || (envPort >= 1 && envPort <= 65535 ? envPort : 0)
            || webCfg.port
            || this.defaultPort
            || DEFAULT_PORT
        );
        return { enabled, host, port };
    }

    getWebPassword() {
        return (this.globalConfig && this.globalConfig.web && this.globalConfig.web.password) || DEFAULT_PASSWORD;
    }

    isSetupRequired() {
        return this.getWebPassword() === DEFAULT_PASSWORD;
    }

    isBindPublic() {
        return isPublicBindHost(this.activeBind.host);
    }

    ensureSetupCode() {
        if (this.isSetupRequired() && this.isBindPublic()) {
            if (!this.setupCode) {
                this.setupCode = generateSetupCode(8);
            }
            return this.setupCode;
        }
        this.setupCode = null;
        return null;
    }

    verifySetupCode(candidate) {
        if (!this.setupCode) return false;
        const clean = String(candidate || "").trim().toUpperCase();
        if (!clean) return false;
        return safeCompare(clean, this.setupCode);
    }

    getWebUrl() {
        if (!this.activeBind.enabled) return null;
        const h = this.activeBind.host;
        const displayHost = (!h || h === "0.0.0.0" || h === "::" || h === "[::]") ? "127.0.0.1" : h;
        const wrapped = displayHost.includes(":") && !displayHost.startsWith("[") ? `[${displayHost}]` : displayHost;
        return `http://${wrapped}:${this.activeBind.port}`;
    }

    loadConfigFromDisk() {
        return loadConfig(this.accountsFile, {
            backupFile: this.backupFile,
            defaultHost: this.defaultHost,
            defaultPort: this.defaultPort,
            onLog: (tag, msg) => this.log(tag, msg),
            onRaw: raw => { this.lastFileContent = raw; },
        });
    }

    saveConfigToDisk(config) {
        return saveConfig(config, this.accountsFile, {
            backupFile: this.backupFile,
            onRaw: raw => { this.lastFileContent = raw; },
        });
    }

    scheduleFarmStateSave() {
        if (this.farmStateSaveTimer) return;
        this.farmStateSaveTimer = setTimeout(() => {
            this.farmStateSaveTimer = null;
            this.flushFarmState();
        }, 2000);
        if (typeof this.farmStateSaveTimer.unref === "function") {
            this.farmStateSaveTimer.unref();
        }
    }

    flushFarmState() {
        if (this.farmStateSaveTimer) {
            clearTimeout(this.farmStateSaveTimer);
            this.farmStateSaveTimer = null;
        }
        for (const [key, client] of this.clientsMap.entries()) {
            this.farmState.accounts[key] = client.exportFarmState();
        }
        try {
            saveFarmState(this.farmState, this.farmStateFile);
        } catch (err) {
            this.log("SYS", `Không lưu được farm_state.json: ${err.message}`);
        }
    }

    createClientDeps(accountKey) {
        return {
            getWatchConfig: () => this.globalConfig.watch,
            getDeadChatConfig: () => this.globalConfig.deadChat,
            getVoiceState: userId => this.voiceStatesMap.get(userId) || null,
            onVoiceState: (guildId, userId, channelId, selfStream) => this.recordVoiceState(guildId, userId, channelId, selfStream),
            onMessage: msg => this.handleIncomingMessage(msg),
            onDeadChatGuildResolved: (channelId, guildId) => this.resolvedChannelGuilds.set(String(channelId), String(guildId)),
            onReadyResolveDeadChat: () => this.resolveAndSubscribeDeadChatGuild(),
            ensureGameCatalog: (token, proxy) => this.gameCatalog.load(token, proxy),
            pickRandomGames: (count, excludeIds) => this.gameCatalog.pickRandom(count, excludeIds),
            initialFarmState: this.farmState.accounts[accountKey] || { claimedIds: [], farmMinutes: 0 },
            onFarmStateChange: (key, data) => {
                this.farmState.accounts[key] = data;
                this.scheduleFarmStateSave();
            },
            onLog: (tag, msg) => this.log(tag, msg),
            discordApi: this.api,
            WebSocketImpl: this.WebSocketImpl,
            gatewayUrl: this.gatewayUrl,
        };
    }

    recordVoiceState(guildId, userId, channelId, selfStream) {
        if (!userId) return;
        const prev = this.voiceStatesMap.get(userId);
        const next = channelId
            ? { guildId: String(guildId || ""), channelId: String(channelId), streaming: Boolean(selfStream) }
            : null;

        if (next) this.voiceStatesMap.set(userId, next);
        else this.voiceStatesMap.delete(userId);

        if (this.globalConfig.watch.enabled && this.globalConfig.watch.userId === userId) {
            if (JSON.stringify(prev) !== JSON.stringify(next)) {
                this.applyWatchTargetUpdate();
            }
        }
    }

    applyWatchTargetUpdate() {
        for (const c of this.clientsMap.values()) {
            if (c.isOnlineReady()) c.syncVoiceAndWatch();
        }
    }

    handleIncomingMessage(msg) {
        if (!msg || !msg.id || !msg.channel_id || !msg.author) return;
        if (this.seenMessageIds.has(msg.id)) return;

        const ownIds = new Set();
        let anyOnline = false;
        for (const c of this.clientsMap.values()) {
            if (c.userId) ownIds.add(c.userId);
            if (c.isOnlineReady()) anyOnline = true;
        }
        if (!anyOnline) return;

        this.seenMessageIds.add(msg.id);
        if (this.seenMessageIds.size > 600) {
            this.seenMessageIds.delete(this.seenMessageIds.values().next().value);
        }

        if (msg.guild_id) {
            this.resolvedChannelGuilds.set(String(msg.channel_id), String(msg.guild_id));
        }

        if (ownIds.has(msg.author.id)) return;
        this.stats.messagesSeen++;

        const dc = this.globalConfig.deadChat;
        if (dc.enabled && dc.channelId && !(dc.ignoreBots && msg.author.bot)) {
            const dcGuild = this.resolvedChannelGuilds.get(dc.channelId);
            if (msg.channel_id === dc.channelId || (dcGuild && msg.guild_id && String(msg.guild_id) === dcGuild)) {
                this.deadChatState.lastActivityAt = Date.now();
                this.deadChatState.lastSentAt = 0;
                this.deadChatState.nextRetryAt = 0;
            }
        }
    }

    async resolveAndSubscribeDeadChatGuild() {
        const chId = this.globalConfig.deadChat.enabled ? this.globalConfig.deadChat.channelId : "";
        if (!chId) return;

        const online = [...this.clientsMap.values()].filter(c => c.isOnlineReady());
        if (online.length === 0) return;

        let guildId = this.resolvedChannelGuilds.get(chId);
        if (!guildId) {
            for (const c of online) {
                const res = await this.api("GET", `/channels/${chId}`, c.acc.token, null, true, c.getApiOptions());
                if (res && res.ok && res.data && res.data.guild_id) {
                    guildId = String(res.data.guild_id);
                    this.resolvedChannelGuilds.set(chId, guildId);
                    break;
                }
            }
        }

        if (guildId) {
            for (const c of online) {
                if (c.guildIds.has(guildId)) {
                    c.subscribeGuild(guildId, chId);
                }
            }
        }
    }

    getEligibleClientsForChannel(channelId, guildId = null) {
        const resolvedGuild = guildId || this.resolvedChannelGuilds.get(channelId) || null;
        const ready = [...this.clientsMap.values()].filter(c => c.isOnlineReady() && !c.noAccessChannels.has(channelId));
        if (!resolvedGuild) return ready;
        return ready.filter(c => c.guildIds.has(resolvedGuild));
    }

    async triggerDeadChatBroadcast(manual = false) {
        const dc = this.globalConfig.deadChat;
        if (!dc.channelId) {
            this.log("DEADCHAT", "Chưa điền Channel ID cho Dead Chat.");
            return { ok: false, sentOk: 0, total: 0, error: "Chưa có Channel ID cho Dead Chat." };
        }
        if (this.deadChatState.sending) {
            return { ok: false, sentOk: 0, total: 0, error: "Đang gửi đợt Dead Chat trước đó." };
        }

        if (!this.resolvedChannelGuilds.has(dc.channelId)) {
            await this.resolveAndSubscribeDeadChatGuild();
        }

        const eligible = this.getEligibleClientsForChannel(dc.channelId);
        if (eligible.length === 0) {
            this.log("DEADCHAT", `Không có acc nào sẵn sàng trong server chứa kênh ${dc.channelId}`);
            return { ok: false, sentOk: 0, total: 0, error: "Không có acc nào online trong server này." };
        }

        this.deadChatState.sending = true;
        this.log("DEADCHAT", `${manual ? "Test gửi" : "Server im ắng"} -> gửi đồng loạt ${eligible.length} acc vào ${dc.channelId}`);

        let sentOk = 0;
        let maxRetryAfterMs = 0;
        try {
            await Promise.all(eligible.map((client, idx) => new Promise(resolve => {
                setTimeout(async () => {
                    try {
                        const result = await client.sendChannelMessage(dc.channelId, dc.message);
                        if (result && result.ok) {
                            sentOk++;
                        } else if (result && result.retryAfterMs > maxRetryAfterMs) {
                            maxRetryAfterMs = result.retryAfterMs;
                        }
                    } catch (_) { }
                    resolve();
                }, idx * dc.staggerMs);
            })));
        } finally {
            this.deadChatState.sending = false;
        }

        if (sentOk > 0) {
            this.stats.deadChatRounds++;
            this.deadChatState.lastSentAt = Date.now();
            this.deadChatState.nextRetryAt = maxRetryAfterMs > 0 ? Date.now() + maxRetryAfterMs : 0;
        } else {
            this.deadChatState.nextRetryAt = Date.now() + Math.max(30000, maxRetryAfterMs);
        }

        return {
            ok: sentOk > 0,
            sentOk,
            total: eligible.length,
            retryAfterMs: maxRetryAfterMs,
            ...(sentOk > 0 ? {} : { error: `Gửi thất bại (0/${eligible.length} acc).` }),
        };
    }

    getDeadChatRemainingSec() {
        const dc = this.globalConfig.deadChat;
        if (!dc.enabled || !dc.channelId) return 0;
        const intervalMs = dc.intervalMinutes * 60 * 1000;
        const refTime = Math.max(this.deadChatState.lastActivityAt, this.deadChatState.lastSentAt);
        const nextAt = Math.max(refTime + intervalMs, this.deadChatState.nextRetryAt || 0);
        return Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
    }

    startDeadChatTicker() {
        if (this.deadChatTicker) clearInterval(this.deadChatTicker);
        this.deadChatTicker = setInterval(() => {
            const dc = this.globalConfig.deadChat;
            if (!dc.enabled || !dc.channelId || this.deadChatState.sending) return;
            if (Date.now() < (this.deadChatState.nextRetryAt || 0)) return;
            const intervalMs = dc.intervalMinutes * 60 * 1000;
            const refTime = Math.max(this.deadChatState.lastActivityAt, this.deadChatState.lastSentAt);
            if (Date.now() - refTime >= intervalMs) {
                this.triggerDeadChatBroadcast(false);
            }
        }, 10000);
        if (typeof this.deadChatTicker.unref === "function") {
            this.deadChatTicker.unref();
        }
    }

    findClientByName(name) {
        const key = normalizeAccountKey(name);
        if (!key) return null;
        return this.clientsMap.get(key) || null;
    }

    async syncFromFile(reason = "khởi động") {
        if (this.shuttingDown) return;
        if (this.syncInProgress) {
            this.syncQueuedReason = reason;
            return;
        }
        this.syncInProgress = true;

        try {
            const config = this.loadConfigFromDisk();
            if (!config) return;

            const prevWatch = JSON.stringify(this.globalConfig.watch);
            const prevDead = JSON.stringify(this.globalConfig.deadChat);
            const prevDeadEnabled = this.globalConfig.deadChat.enabled;
            const prevDeadChan = this.globalConfig.deadChat.channelId;

            this.globalConfig = config;
            this.ensureSetupCode();

            if ((config.deadChat.enabled && !prevDeadEnabled) || config.deadChat.channelId !== prevDeadChan) {
                this.deadChatState.lastActivityAt = Date.now();
                this.deadChatState.lastSentAt = 0;
                this.deadChatState.nextRetryAt = 0;
            }

            const { defaults, accounts } = config;
            const normalizedRaw = accounts
                .map((rawAcc, idx) => normalizeAccount(rawAcc, defaults, idx))
                .filter(a => a.token && !a.token.includes("DAN_TOKEN"));

            if (this.gameCatalog.size === 0 && normalizedRaw.length > 0) {
                const first = normalizedRaw.find(a => !a.proxyError);
                if (first) await this.gameCatalog.load(first.token, first.proxy);
            }

            const activeKeys = new Set();
            const seenTokens = new Set();
            const toStart = [];

            for (const acc of normalizedRaw) {
                if (seenTokens.has(acc.token)) {
                    this.log("SYS", `Bỏ qua tài khoản trùng token: ${acc.name}`);
                    continue;
                }
                seenTokens.add(acc.token);

                let uniqueName = acc.name;
                let key = normalizeAccountKey(uniqueName);
                if (activeKeys.has(key)) {
                    let suffix = 2;
                    while (activeKeys.has(normalizeAccountKey(`${acc.name}#${suffix}`))) {
                        suffix++;
                    }
                    uniqueName = `${acc.name}#${suffix}`;
                    key = normalizeAccountKey(uniqueName);
                    this.log("SYS", `Tên tài khoản trùng '${acc.name}', tự đổi runtime thành '${uniqueName}'.`);
                    acc.name = uniqueName;
                }
                activeKeys.add(key);

                if (this.clientsMap.has(key)) {
                    this.clientsMap.get(key).updateConfig(acc);
                } else {
                    const client = new VoiceStreamClient(acc, this.createClientDeps(key));
                    this.clientsMap.set(key, client);
                    toStart.push(client);
                }
            }

            let removedCount = 0;
            for (const [key, client] of this.clientsMap.entries()) {
                if (!activeKeys.has(key)) {
                    this.farmState.accounts[key] = client.exportFarmState();
                    client.stop(true);
                    this.clientsMap.delete(key);
                    removedCount++;
                }
            }

            if (prevWatch !== JSON.stringify(this.globalConfig.watch)) {
                this.applyWatchTargetUpdate();
            }
            if (prevDead !== JSON.stringify(this.globalConfig.deadChat)) {
                for (const c of this.clientsMap.values()) c.noAccessChannels.clear();
                this.resolveAndSubscribeDeadChatGuild();
            }

            if (toStart.length > 0 || removedCount > 0 || reason !== "hot-reload") {
                this.log("SYS", `Sync (${reason}): +${toStart.length} -${removedCount} | ${this.clientsMap.size} acc | ${this.gameCatalog.size} game`);
            }

            for (let i = 0; i < toStart.length; i++) {
                if (this.shuttingDown) break;
                const client = toStart[i];
                if (this.clientsMap.get(client.accountKey) !== client || client.paused) continue;
                client.start();
                if (i < toStart.length - 1 && this.startDelayMs > 0) {
                    await sleep(this.startDelayMs);
                }
            }
        } finally {
            this.syncInProgress = false;
            if (this.syncQueuedReason && !this.shuttingDown) {
                const nextReason = this.syncQueuedReason;
                this.syncQueuedReason = null;
                await this.syncFromFile(nextReason);
            }
        }
    }

    async completeSetup({ password, setupCode, guildId, channelId, isLocalRequest }) {
        if (!this.isSetupRequired()) {
            return { ok: false, status: 409, error: "Thiết lập ban đầu đã hoàn tất." };
        }
        if (!isLocalRequest && !this.verifySetupCode(setupCode)) {
            return { ok: false, status: 403, error: "Mã thiết lập (setupCode) không đúng." };
        }
        const pw = String(password || "").trim();
        if (pw.length < 6) {
            return { ok: false, status: 400, error: "Mật khẩu phải có ít nhất 6 ký tự." };
        }
        if (pw === DEFAULT_PASSWORD) {
            return { ok: false, status: 400, error: "Vui lòng chọn mật khẩu khác mật khẩu mặc định." };
        }

        const cfg = this.loadConfigFromDisk();
        if (!cfg) return { ok: false, status: 500, error: "Lỗi đọc accounts.json." };

        cfg.web.password = pw;
        if (guildId !== undefined && String(guildId).trim() !== "") {
            const gId = extractSnowflake(guildId);
            if (!gId) return { ok: false, status: 400, error: "Guild ID mặc định không hợp lệ." };
            cfg.defaults.guildId = gId;
        }
        if (channelId !== undefined && String(channelId).trim() !== "") {
            const cId = extractSnowflake(channelId);
            if (!cId) return { ok: false, status: 400, error: "Voice Channel ID mặc định không hợp lệ." };
            cfg.defaults.channelId = cId;
        }

        this.saveConfigToDisk(cfg);
        this.globalConfig = cfg;
        this.setupCode = null;
        this.log("WEB", "Đã hoàn tất thiết lập mật khẩu lần đầu.");
        return { ok: true, message: "Thiết lập thành công." };
    }

    async upsertAccountData(payload = {}) {
        const cleanName = String(payload.name || "").trim();
        const originalName = String(payload.originalName || "").trim();
        if (!cleanName) return { ok: false, error: "Thiếu tên tài khoản." };

        const config = this.loadConfigFromDisk();
        if (!config) return { ok: false, error: "Lỗi đọc accounts.json." };

        const newKey = normalizeAccountKey(cleanName);
        const origKey = originalName ? normalizeAccountKey(originalName) : "";

        let entry = null;
        if (origKey) {
            entry = config.accounts.find(a => normalizeAccountKey(a.name) === origKey) || null;
            if (!entry) {
                return { ok: false, error: `Không tìm thấy tài khoản gốc '${originalName}'.` };
            }
            if (origKey !== newKey) {
                const nameConflict = config.accounts.find(a => a !== entry && normalizeAccountKey(a.name) === newKey);
                if (nameConflict) {
                    return { ok: false, error: `Tên tài khoản '${cleanName}' đã tồn tại.` };
                }
            }
        } else {
            entry = config.accounts.find(a => normalizeAccountKey(a.name) === newKey) || null;
        }

        const rawToken = payload.token !== undefined && payload.token !== null ? String(payload.token) : "";
        let cleanedToken = cleanToken(rawToken);
        if (!cleanedToken) {
            if (entry && entry.token) {
                cleanedToken = cleanToken(entry.token);
            } else {
                return { ok: false, error: "Thiếu token." };
            }
        } else if (!isTokenFormatValid(cleanedToken)) {
            return { ok: false, error: `Token sai định dạng (${maskToken(cleanedToken)}).` };
        }

        const dupToken = config.accounts.find(a => a !== entry && cleanToken(a.token) === cleanedToken);
        if (dupToken) {
            return { ok: false, error: `Trùng token với ${dupToken.name}.` };
        }

        let proxyToSave;
        if (payload.proxy !== undefined) {
            const rawProxy = payload.proxy === null ? "" : String(payload.proxy).trim();
            if (!rawProxy) {
                proxyToSave = "";
            } else {
                const check = validateProxyUrl(rawProxy);
                if (!check.ok) {
                    return { ok: false, error: `Proxy không hợp lệ: ${check.error}` };
                }
                proxyToSave = check.normalized;
            }
        }

        let guildToSave;
        if (payload.guildId !== undefined) {
            const s = String(payload.guildId || "").trim();
            if (!s) {
                guildToSave = "";
            } else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "Guild ID không hợp lệ." };
                guildToSave = id;
            }
        }

        let channelToSave;
        if (payload.channelId !== undefined) {
            const s = String(payload.channelId || "").trim();
            if (!s) {
                channelToSave = "";
            } else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "Voice Channel ID không hợp lệ." };
                channelToSave = id;
            }
        }

        const target = entry || { name: cleanName, token: cleanedToken };
        target.name = cleanName;
        target.token = cleanedToken;

        if (guildToSave !== undefined) {
            if (guildToSave) target.guildId = guildToSave;
            else delete target.guildId;
        }
        if (channelToSave !== undefined) {
            if (channelToSave) target.channelId = channelToSave;
            else delete target.channelId;
        }
        if (proxyToSave !== undefined) {
            if (proxyToSave) target.proxy = proxyToSave;
            else delete target.proxy;
        }

        if (payload.status !== undefined && String(payload.status).trim() !== "") {
            target.status = normalizeStatus(payload.status);
        }
        if (payload.selfMute !== undefined) target.selfMute = Boolean(payload.selfMute);
        if (payload.selfDeaf !== undefined) target.selfDeaf = Boolean(payload.selfDeaf);
        if (payload.selfVideo !== undefined) target.selfVideo = Boolean(payload.selfVideo);
        if (payload.stream !== undefined) target.stream = Boolean(payload.stream);
        if (payload.farmGameTime !== undefined) target.farmGameTime = Boolean(payload.farmGameTime);
        if (payload.gameSlots !== undefined) {
            target.gameSlots = Math.max(1, Math.min(5, Math.floor(Number(payload.gameSlots) || 3)));
        }
        if (payload.rotateGameHours !== undefined) {
            target.rotateGameHours = Math.max(1, Number(payload.rotateGameHours) || 6);
        }

        if (!entry) config.accounts.push(target);

        if (origKey && origKey !== newKey && this.clientsMap.has(origKey)) {
            const existingClient = this.clientsMap.get(origKey);
            this.clientsMap.delete(origKey);
            existingClient.accountKey = newKey;
            existingClient.tag = cleanName;
            this.clientsMap.set(newKey, existingClient);
            if (this.farmState.accounts[origKey]) {
                this.farmState.accounts[newKey] = this.farmState.accounts[origKey];
                delete this.farmState.accounts[origKey];
                this.scheduleFarmStateSave();
            }
        }

        this.saveConfigToDisk(config);
        await this.syncFromFile("upsert");

        return {
            ok: true,
            name: cleanName,
            tokenMask: maskToken(cleanedToken),
            hasProxy: Boolean(target.proxy),
            proxyMasked: target.proxy ? maskProxyUrl(target.proxy) : "",
        };
    }

    async deleteAccountByName(name) {
        const target = normalizeAccountKey(name);
        if (!target) return { ok: false, error: "Thiếu tên tài khoản." };

        const config = this.loadConfigFromDisk();
        if (!config) return { ok: false, error: "Lỗi đọc accounts.json." };

        const before = config.accounts.length;
        config.accounts = config.accounts.filter(a => normalizeAccountKey(a.name) !== target);
        if (config.accounts.length === before) {
            return { ok: false, error: `Không tìm thấy ${name}.` };
        }

        this.saveConfigToDisk(config);
        await this.syncFromFile("delete");
        return { ok: true };
    }

    async updateDefaults(patch = {}) {
        const cfg = this.loadConfigFromDisk();
        if (!cfg) return { ok: false, error: "Lỗi đọc accounts.json." };

        if (patch.guildId !== undefined) {
            const s = String(patch.guildId || "").trim();
            if (!s) cfg.defaults.guildId = "";
            else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "Guild ID mặc định không hợp lệ." };
                cfg.defaults.guildId = id;
            }
        }
        if (patch.channelId !== undefined) {
            const s = String(patch.channelId || "").trim();
            if (!s) cfg.defaults.channelId = "";
            else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "Voice Channel ID mặc định không hợp lệ." };
                cfg.defaults.channelId = id;
            }
        }
        if (patch.selfMute !== undefined) cfg.defaults.selfMute = Boolean(patch.selfMute);
        if (patch.selfDeaf !== undefined) cfg.defaults.selfDeaf = Boolean(patch.selfDeaf);
        if (patch.selfVideo !== undefined) cfg.defaults.selfVideo = Boolean(patch.selfVideo);
        if (patch.stream !== undefined) cfg.defaults.stream = Boolean(patch.stream);
        if (patch.status !== undefined) cfg.defaults.status = normalizeStatus(patch.status);
        if (patch.farmGameTime !== undefined) cfg.defaults.farmGameTime = Boolean(patch.farmGameTime);
        if (patch.gameSlots !== undefined) {
            cfg.defaults.gameSlots = Math.max(1, Math.min(5, Math.floor(Number(patch.gameSlots) || 3)));
        }
        if (patch.rotateGameHours !== undefined) {
            cfg.defaults.rotateGameHours = Math.max(1, Number(patch.rotateGameHours) || 6);
        }

        this.saveConfigToDisk(cfg);
        await this.syncFromFile("defaults");
        return { ok: true, defaults: cfg.defaults, message: "Đã lưu cấu hình mặc định." };
    }

    async updateWatch(patch = {}) {
        const cfg = this.loadConfigFromDisk();
        if (!cfg) return { ok: false, error: "Lỗi đọc accounts.json." };

        if (patch.enabled !== undefined) cfg.watch.enabled = Boolean(patch.enabled);
        if (patch.userId !== undefined) {
            const s = String(patch.userId || "").trim();
            if (!s) cfg.watch.userId = "";
            else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "User ID không hợp lệ." };
                cfg.watch.userId = id;
            }
        }
        if (patch.follow !== undefined) cfg.watch.follow = Boolean(patch.follow);

        if (cfg.watch.enabled && !cfg.watch.userId) {
            return { ok: false, error: "Vui lòng nhập User ID trước khi bật Watcher." };
        }

        this.saveConfigToDisk(cfg);
        await this.syncFromFile("watch");
        return {
            ok: true,
            watch: cfg.watch,
            message: cfg.watch.enabled ? `Đã bật Watcher (${cfg.watch.userId}).` : "Đã tắt Watcher.",
        };
    }

    async updateDeadChat(patch = {}) {
        const cfg = this.loadConfigFromDisk();
        if (!cfg) return { ok: false, error: "Lỗi đọc accounts.json." };

        if (patch.enabled !== undefined) cfg.deadChat.enabled = Boolean(patch.enabled);
        if (patch.channelId !== undefined) {
            const s = String(patch.channelId || "").trim();
            if (!s) cfg.deadChat.channelId = "";
            else {
                const id = extractSnowflake(s);
                if (!id) return { ok: false, error: "Channel ID không hợp lệ." };
                cfg.deadChat.channelId = id;
            }
        }
        if (patch.message !== undefined) {
            const msg = String(patch.message || "").trim();
            if (!msg) return { ok: false, error: "Nội dung tin nhắn Dead Chat không được rỗng." };
            cfg.deadChat.message = msg;
        }
        if (patch.intervalMinutes !== undefined) {
            const mins = Number(patch.intervalMinutes);
            if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
                return { ok: false, error: "intervalMinutes phải từ 1 đến 1440." };
            }
            cfg.deadChat.intervalMinutes = Math.floor(mins);
        }
        if (patch.staggerMs !== undefined) {
            const st = Number(patch.staggerMs);
            if (!Number.isFinite(st) || st < 100 || st > 5000) {
                return { ok: false, error: "staggerMs phải từ 100 đến 5000." };
            }
            cfg.deadChat.staggerMs = Math.floor(st);
        }
        if (patch.ignoreBots !== undefined) cfg.deadChat.ignoreBots = Boolean(patch.ignoreBots);

        if (cfg.deadChat.enabled && !cfg.deadChat.channelId) {
            return { ok: false, error: "Vui lòng nhập Channel ID trước khi bật Dead Chat." };
        }

        this.saveConfigToDisk(cfg);
        await this.syncFromFile("deadchat");
        return {
            ok: true,
            deadChat: cfg.deadChat,
            message: cfg.deadChat.enabled ? `Đã bật Dead Chat (${cfg.deadChat.intervalMinutes}p).` : "Đã tắt Dead Chat.",
        };
    }

    async updateWebPassword({ currentPassword, newPassword } = {}) {
        const cur = String(currentPassword || "");
        const next = String(newPassword || "").trim();

        if (!safeCompare(cur, this.getWebPassword())) {
            return { ok: false, status: 403, error: "Mật khẩu hiện tại không đúng." };
        }
        if (next.length < 6) {
            return { ok: false, status: 400, error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
        }
        if (next === DEFAULT_PASSWORD) {
            return { ok: false, status: 400, error: "Mật khẩu mới không được trùng mật khẩu mặc định." };
        }

        const cfg = this.loadConfigFromDisk();
        if (!cfg) return { ok: false, status: 500, error: "Lỗi đọc accounts.json." };

        cfg.web.password = next;
        this.saveConfigToDisk(cfg);
        this.globalConfig = cfg;
        this.setupCode = null;
        this.log("WEB", "Đã đổi mật khẩu Web Dashboard.");
        return { ok: true, message: "Đã đổi mật khẩu thành công." };
    }

    pauseAccount(name, minutes = 0) {
        const c = this.findClientByName(name);
        if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
        c.pause(Number(minutes) || 0);
        return { ok: true, message: `Đã tạm ngắt ${c.tag}.` };
    }

    resumeAccount(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            c.resume();
            return { ok: true, message: `Đã cho ${c.tag} quay lại.` };
        }
        let count = 0;
        for (const c of this.clientsMap.values()) {
            if (c.paused) {
                c.resume();
                count++;
            }
        }
        return { ok: true, count, message: count > 0 ? `Đã resume ${count} acc.` : "Không có acc nào đang tạm ngắt." };
    }

    rejoinAccount(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            c.rejoinNow();
            return { ok: true, message: `Đã gửi rejoin cho ${c.tag}.` };
        }
        let count = 0;
        for (const c of this.clientsMap.values()) {
            if (c.rejoinNow()) count++;
        }
        return { ok: true, count, message: `Đã gửi rejoin cho ${count} acc.` };
    }

    async startAccount(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            c.start();
            return { ok: true, message: `Đã bật ${c.tag}.` };
        }
        await this.syncFromFile("start");
        const stopped = [...this.clientsMap.values()].filter(c => c.stopped && !c.paused && !c.authFailed);
        for (let i = 0; i < stopped.length; i++) {
            stopped[i].start();
            if (i < stopped.length - 1 && this.startDelayMs > 0) await sleep(this.startDelayMs);
        }
        return { ok: true, count: stopped.length, message: `Đã bật ${stopped.length} acc.` };
    }

    stopAccount(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            c.stop();
            return { ok: true, message: `Đã dừng ${c.tag}.` };
        }
        let count = 0;
        for (const c of this.clientsMap.values()) {
            c.stop();
            count++;
        }
        return { ok: true, count, message: `Đã dừng ${count} acc.` };
    }

    async checkAccount(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            const r = await this.api("GET", "/users/@me", c.acc.token, null, false, c.getApiOptions());
            if (r.status === 200 && r.data) {
                return { ok: true, name: c.tag, username: r.data.username, message: `${c.tag}: OK (@${r.data.username})` };
            }
            return { ok: false, name: c.tag, status: r.status, message: `${c.tag}: LỖI HTTP ${r.status}${r.error ? ` (${r.error})` : ""}` };
        }

        const results = [];
        for (const c of this.clientsMap.values()) {
            const r = await this.api("GET", "/users/@me", c.acc.token, null, false, c.getApiOptions());
            const ok = r.status === 200 && Boolean(r.data);
            results.push({
                name: c.tag,
                ok,
                status: r.status,
                username: ok ? r.data.username : null,
                message: ok ? `${c.tag}: OK (@${r.data.username})` : `${c.tag}: LỖI HTTP ${r.status}`,
            });
            this.log(c.tag, ok ? `OK @${r.data.username}` : `LỖI HTTP ${r.status}`);
        }
        return {
            ok: results.every(r => r.ok),
            results,
            message: `Đã check ${results.filter(r => r.ok).length}/${results.length} acc OK.`,
        };
    }

    async testProxy({ proxy, name } = {}) {
        let targetProxy = proxy !== undefined && proxy !== null ? String(proxy).trim() : "";
        if (!targetProxy && name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            targetProxy = c.acc.proxy || "";
            if (!targetProxy && c.acc.proxyError) {
                return { ok: false, latencyMs: 0, masked: "(proxy không hợp lệ)", error: c.acc.proxyError, message: c.acc.proxyError };
            }
        }
        if (!targetProxy) {
            return { ok: false, latencyMs: 0, masked: "", error: "Chưa nhập proxy URL.", message: "Chưa nhập proxy URL." };
        }

        const r = await testProxyReachability(targetProxy, this.options.proxyTestOptions || {});
        return {
            ...r,
            message: r.ok ? `Proxy OK (${r.latencyMs}ms, HTTP ${r.status})` : `Proxy lỗi: ${r.error || `HTTP ${r.status}`}`,
        };
    }

    rollGames(name = "") {
        if (name) {
            const c = this.findClientByName(name);
            if (!c) return { ok: false, status: 404, error: `Không thấy ${name}.` };
            if (c.isOnlineReady()) c.rollGames();
            return { ok: true, message: `Đã đổi game cho ${c.tag}.` };
        }
        let count = 0;
        for (const c of this.clientsMap.values()) {
            if (c.isOnlineReady()) {
                c.rollGames();
                count++;
            }
        }
        return { ok: true, count, message: `Đã đổi game cho ${count} acc.` };
    }

    getStatusSnapshot(options = {}) {
        const logs = options.tag
            ? this.recentLogs.filter(l => l.tag.toLowerCase() === String(options.tag).trim().toLowerCase())
            : this.recentLogs;

        return {
            ok: true,
            version: VERSION,
            platform: this.platform,
            uptimeSec: Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000)),
            accounts: [...this.clientsMap.values()].map(c => c.toJSON()),
            defaults: { ...this.globalConfig.defaults },
            watch: { ...this.globalConfig.watch },
            deadChat: { ...this.globalConfig.deadChat },
            deadChatRemainingSec: this.getDeadChatRemainingSec(),
            web: {
                enabled: this.activeBind.enabled,
                host: this.activeBind.host,
                port: this.activeBind.port,
                setupRequired: this.isSetupRequired(),
                bindPublic: this.isBindPublic(),
            },
            stats: { ...this.stats },
            logs,
            catalogCount: this.gameCatalog.size,
        };
    }

    async start() {
        this.shuttingDown = false;
        this.farmState = loadFarmState(this.farmStateFile);

        const cfg = this.loadConfigFromDisk();
        if (cfg) this.globalConfig = cfg;

        this.activeBind = this.getEffectiveWebBind(this.globalConfig);
        const setupCode = this.ensureSetupCode();

        if (this.activeBind.enabled) {
            this.webServer = createWebServer(this, {
                host: this.activeBind.host,
                port: this.activeBind.port,
            });
            try {
                const bound = await this.webServer.listen();
                if (bound && bound.port) this.activeBind.port = bound.port;
                this.log("WEB", `Panel: http://${this.activeBind.host}:${this.activeBind.port}`);
            } catch (err) {
                this.log("WEB", `Lỗi port ${this.activeBind.port}: ${err.message}`);
            }
        }

        if (setupCode) {
            if (!this.silentConsole) {
                console.log(`[${formatTime()}] [SETUP] Lần đầu chạy public (${this.activeBind.host}) — Mã thiết lập 1 lần: ${setupCode}`);
            }
            this.log("SETUP", `Lần đầu chạy public (${this.activeBind.host}) — xem mã thiết lập 1 lần trên console server.`);
        }

        this.startDeadChatTicker();
        this.watcher = createAccountsWatcher(
            this.accountsFile,
            () => this.lastFileContent,
            raw => {
                this.lastFileContent = raw;
                this.syncFromFile("hot-reload");
            },
            this.watchIntervalMs
        );

        await this.syncFromFile("khởi động");

        return {
            webUrl: this.getWebUrl(),
            host: this.activeBind.host,
            port: this.activeBind.port,
            enabled: this.activeBind.enabled,
            setupRequired: this.isSetupRequired(),
            bindPublic: this.isBindPublic(),
            setupCode,
        };
    }

    async shutdown() {
        if (this.shuttingDown) return;
        this.shuttingDown = true;

        if (this.watcher) {
            this.watcher.close();
            this.watcher = null;
        }
        if (this.deadChatTicker) {
            clearInterval(this.deadChatTicker);
            this.deadChatTicker = null;
        }

        const leavePromises = [];
        for (const c of this.clientsMap.values()) {
            const p = c.stop(true);
            if (p && typeof p.then === "function") leavePromises.push(p);
            leavePromises.push(c.flushPendingLeaves());
        }

        this.flushFarmState();

        const serverClosePromise = this.webServer
            ? this.webServer.close().catch(() => {})
            : Promise.resolve();

        await Promise.allSettled([...leavePromises, serverClosePromise]);
        this.webServer = null;
    }
}

function createManager(options = {}) {
    return new FarmManager(options);
}

module.exports = {
    FarmManager,
    createManager,
};
