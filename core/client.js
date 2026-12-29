"use strict";

const {
    GATEWAY_URL,
    SUPER_PROPS_OBJ,
    CONNECT_TIMEOUT_MS,
    SCIENCE_BEAT_MS,
    SCIENCE_JITTER_MS,
    STREAM_DELETE_MAX_RETRIES,
    STREAM_DELETE_WINDOW_MS,
    STREAM_DELETE_BACKOFF_MS,
} = require("./constants");
const {
    maskToken,
    isTokenFormatValid,
    generateNonce,
    sanitizeMentions,
    normalizeAccountKey,
} = require("./utils");
const { createProxyAgent, validateProxyUrl, maskProxyUrl } = require("./proxy");
const { discordApi: defaultDiscordApi } = require("./discord-api");
const { buildScienceGameEvents } = require("./game-catalog");

function loadDefaultWebSocket() {
    try {
        return require("ws");
    } catch (_) {
        return globalThis.WebSocket || null;
    }
}

async function decodeWsData(data) {
    if (typeof data === "string") return data;
    if (Buffer.isBuffer(data)) return data.toString("utf8");
    if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8");
    if (ArrayBuffer.isView(data)) {
        return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("utf8");
    }
    if (data && typeof data.arrayBuffer === "function") {
        const ab = await data.arrayBuffer();
        return Buffer.from(ab).toString("utf8");
    }
    if (data && typeof data.text === "function") {
        return await data.text();
    }
    return String(data);
}

class VoiceStreamClient {
    constructor(acc, deps = {}) {
        this.acc = acc;
        this.accountKey = normalizeAccountKey(acc.name);
        this.tag = acc.name;
        this.deps = deps;

        this.WebSocketImpl = deps.WebSocketImpl !== undefined ? deps.WebSocketImpl : loadDefaultWebSocket();
        this.api = deps.discordApi || defaultDiscordApi;
        this.gatewayUrl = deps.gatewayUrl || GATEWAY_URL;
        this.connectTimeoutMs = Number(deps.connectTimeoutMs) || CONNECT_TIMEOUT_MS;
        this.scienceBeatMs = Number(deps.scienceBeatMs) || SCIENCE_BEAT_MS;
        this.scienceJitterMs = deps.scienceJitterMs !== undefined ? Number(deps.scienceJitterMs) : SCIENCE_JITTER_MS;
        this.streamDeleteMaxRetries = Number(deps.streamDeleteMaxRetries) || STREAM_DELETE_MAX_RETRIES;
        this.streamDeleteWindowMs = Number(deps.streamDeleteWindowMs) || STREAM_DELETE_WINDOW_MS;
        this.streamDeleteBackoffMs = Number(deps.streamDeleteBackoffMs) || STREAM_DELETE_BACKOFF_MS;

        this.ws = null;
        this.connectionEpoch = 0;
        this.seq = null;
        this.sessionId = null;
        this.analyticsToken = null;
        this.ackReceived = true;

        this.heartbeatTimer = null;
        this.connectTimer = null;
        this.reconnectTimer = null;
        this.rejoinTimer = null;
        this.streamTimer = null;
        this.farmTimer = null;
        this.farmRotateTimer = null;
        this.farmDelayTimer = null;
        this.resumeTimer = null;
        this.resumeAt = null;

        this.stopped = false;
        this.paused = false;
        this.authFailed = false;
        this.invalidConfig = false;
        this.loggedReadySummary = false;
        this.lastError = null;

        this.userId = null;
        this.username = null;
        this.inVoice = false;
        this.currentGuildId = null;
        this.currentChannelId = null;
        this.streaming = false;
        this.streamKey = null;
        this.watchedStreamKey = null;
        this.retryDelay = 5000;

        const initFarm = deps.initialFarmState || {};
        this.farmGames = [];
        this.farmStartedAt = 0;
        this.farmMinutes = Math.max(0, Number(initFarm.farmMinutes) || 0);
        this.farmClaimedIds = new Set(Array.isArray(initFarm.claimedIds) ? initFarm.claimedIds.map(String) : []);
        this.scienceFailCount = 0;
        this.scienceDisabledForAuth = false;
        this.scienceNextRetryAt = 0;

        this.streamDeleteTimestamps = [];
        this.streamBlockedUntil = 0;

        this.noAccessChannels = new Set();
        this.subscribedGuilds = new Set();
        this.guildIds = new Set();

        this.pendingLeavePromises = new Set();
        this.closeTimers = new Set();
    }

    log(msg) {
        if (typeof this.deps.onLog === "function") {
            this.deps.onLog(this.tag, msg);
        }
    }

    getWatchConfig() {
        return typeof this.deps.getWatchConfig === "function"
            ? this.deps.getWatchConfig()
            : { enabled: false, userId: "", follow: true };
    }

    getDeadChatConfig() {
        return typeof this.deps.getDeadChatConfig === "function"
            ? this.deps.getDeadChatConfig()
            : { enabled: false, channelId: "" };
    }

    getApiOptions() {
        return this.acc.proxy ? { proxy: this.acc.proxy } : {};
    }

    isValidConfig() {
        if (!this.acc.token || this.acc.token.includes("DAN_TOKEN")) {
            this.lastError = "Thiếu token.";
            return false;
        }
        if (!isTokenFormatValid(this.acc.token)) {
            this.lastError = `Token sai định dạng (${maskToken(this.acc.token)}).`;
            this.log(this.lastError);
            return false;
        }
        if (this.acc.proxyError) {
            this.lastError = `Proxy không hợp lệ: ${this.acc.proxyError}`;
            this.log(this.lastError);
            return false;
        }
        if (this.acc.proxy) {
            const check = validateProxyUrl(this.acc.proxy);
            if (!check.ok) {
                this.lastError = `Proxy không hợp lệ: ${check.error}`;
                this.log(this.lastError);
                return false;
            }
            if (this.WebSocketImpl === globalThis.WebSocket) {
                this.lastError = "Proxy yêu cầu thư viện 'ws' (npm install) — từ chối kết nối trực tiếp để tránh lộ IP.";
                this.log(this.lastError);
                return false;
            }
        }
        if (!this.acc.guildId) {
            this.lastError = "Thiếu guildId.";
            this.log(this.lastError);
            return false;
        }
        if (!this.acc.channelId) {
            this.lastError = "Thiếu channelId.";
            this.log(this.lastError);
            return false;
        }
        this.lastError = null;
        return true;
    }

    isRunning() {
        return !this.stopped && !this.paused && Boolean(this.ws) && (this.ws.readyState === 0 || this.ws.readyState === 1);
    }

    isOnlineReady() {
        return !this.stopped && !this.paused && !this.authFailed && Boolean(this.userId) && Boolean(this.ws) && this.ws.readyState === 1;
    }

    getDesiredVoice() {
        const w = this.getWatchConfig();
        if (w.enabled && w.follow && w.userId && typeof this.deps.getVoiceState === "function") {
            const target = this.deps.getVoiceState(w.userId);
            if (target && target.guildId && target.channelId) {
                return { guildId: target.guildId, channelId: target.channelId };
            }
        }
        return { guildId: this.acc.guildId, channelId: this.acc.channelId };
    }

    start() {
        if (this.isRunning()) return;
        if (!this.WebSocketImpl) {
            this.stopped = true;
            this.invalidConfig = true;
            this.lastError = "Thiếu thư viện WebSocket (cần Node >= 22 hoặc npm install ws).";
            this.log(this.lastError);
            return;
        }
        if (!this.isValidConfig()) {
            this.stopped = true;
            this.invalidConfig = true;
            return;
        }
        this.clearResumeTimer();
        this.paused = false;
        this.authFailed = false;
        this.invalidConfig = false;
        this.stopped = false;
        this.loggedReadySummary = false;
        this.lastError = null;
        this.scienceDisabledForAuth = false;
        this.scienceFailCount = 0;
        this.scienceNextRetryAt = 0;
        this.streamBlockedUntil = 0;
        this.streamDeleteTimestamps = [];
        this.noAccessChannels.clear();
        this.connect();
    }

    stop(silent = false) {
        this.stopped = true;
        this.paused = false;
        this.invalidConfig = false;
        this.clearResumeTimer();
        this.clearTimers();
        const leavePromise = this.cleanupSocket(true, this.inVoice);
        this.inVoice = false;
        this.streaming = false;
        this.watchedStreamKey = null;
        this.currentGuildId = null;
        this.currentChannelId = null;
        if (!silent) this.log("Đã dừng.");
        return leavePromise;
    }

    pause(minutes = 0) {
        this.paused = true;
        this.stopped = true;
        this.clearResumeTimer();
        this.clearTimers();
        const leavePromise = this.cleanupSocket(true, true);
        this.inVoice = false;
        this.streaming = false;
        this.watchedStreamKey = null;
        this.currentGuildId = null;
        this.currentChannelId = null;

        const mins = Number(minutes) || 0;
        if (mins > 0) {
            this.resumeAt = Date.now() + mins * 60 * 1000;
            this.resumeTimer = setTimeout(() => {
                this.resumeTimer = null;
                this.resumeAt = null;
                this.resume();
            }, mins * 60 * 1000);
            this.log(`Tạm ngắt ${mins}p.`);
        } else {
            this.log("Tạm ngắt.");
        }
        return leavePromise;
    }

    resume() {
        if (!this.paused && this.isRunning()) return;
        this.clearResumeTimer();
        this.paused = false;
        this.start();
    }

    clearResumeTimer() {
        if (this.resumeTimer) {
            clearTimeout(this.resumeTimer);
            this.resumeTimer = null;
        }
        this.resumeAt = null;
    }

    clearFarmTimers() {
        if (this.farmDelayTimer) { clearTimeout(this.farmDelayTimer); this.farmDelayTimer = null; }
        if (this.farmTimer) { clearTimeout(this.farmTimer); this.farmTimer = null; }
        if (this.farmRotateTimer) { clearInterval(this.farmRotateTimer); this.farmRotateTimer = null; }
    }

    emitFarmState() {
        if (typeof this.deps.onFarmStateChange === "function") {
            this.deps.onFarmStateChange(this.accountKey, this.exportFarmState());
        }
    }

    exportFarmState() {
        return {
            claimedIds: [...this.farmClaimedIds],
            farmMinutes: this.farmMinutes,
        };
    }

    scheduleNextScienceBeat() {
        if (this.farmTimer) { clearTimeout(this.farmTimer); this.farmTimer = null; }
        if (this.stopped || this.paused || !this.acc.farmGameTime || this.scienceDisabledForAuth) return;

        const jitter = this.scienceJitterMs > 0 ? Math.floor(Math.random() * this.scienceJitterMs) : 0;
        const waitMs = Math.max(50, this.scienceBeatMs + jitter);
        this.farmTimer = setTimeout(async () => {
            this.farmTimer = null;
            await this.sendFarmScience(false);
            this.scheduleNextScienceBeat();
        }, waitMs);
    }

    async startGameFarming() {
        this.clearFarmTimers();
        if (!this.acc.farmGameTime || this.stopped || this.paused) return;

        const ensureFn = this.deps.ensureGameCatalog;
        const catalog = typeof ensureFn === "function"
            ? await ensureFn(this.acc.token, this.acc.proxy)
            : [];
        if (this.stopped || this.paused || !Array.isArray(catalog) || catalog.length === 0) return;

        this.farmGames = this.pickGames(this.acc.gameSlots);
        this.farmStartedAt = Date.now();
        this.scienceFailCount = 0;
        this.scienceNextRetryAt = 0;
        this.sendPresence();

        const initialJitter = 1000 + Math.floor(Math.random() * 3000);
        this.farmDelayTimer = setTimeout(async () => {
            this.farmDelayTimer = null;
            await this.sendFarmScience(true);
            this.scheduleNextScienceBeat();
        }, initialJitter);

        this.farmRotateTimer = setInterval(() => {
            if (this.stopped || this.paused || !this.acc.farmGameTime) return;
            this.rotateGamesNow();
        }, this.acc.rotateGameHours * 60 * 60 * 1000);
    }

    rotateGamesNow() {
        const nextGames = this.pickGames(this.acc.gameSlots);
        if (nextGames.length === 0) return;
        this.farmGames = nextGames;
        this.farmStartedAt = Date.now();

        if (this.farmDelayTimer) { clearTimeout(this.farmDelayTimer); this.farmDelayTimer = null; }
        if (this.farmTimer) { clearTimeout(this.farmTimer); this.farmTimer = null; }

        if (this.isOnlineReady()) {
            this.sendPresence();
            if (this.acc.farmGameTime && !this.scienceDisabledForAuth) {
                this.sendFarmScience(true).finally(() => {
                    this.scheduleNextScienceBeat();
                });
            }
        }
    }

    pickGames(count) {
        if (typeof this.deps.pickRandomGames === "function") {
            return this.deps.pickRandomGames(count, this.farmClaimedIds);
        }
        return [];
    }

    async sendFarmScience(includeLaunch) {
        if (this.stopped || this.paused || !this.acc.farmGameTime || this.farmGames.length === 0) return false;
        if (this.scienceDisabledForAuth) return false;
        if (this.scienceNextRetryAt > Date.now()) return false;

        const events = buildScienceGameEvents(this.farmGames, includeLaunch);
        const body = this.analyticsToken ? { token: this.analyticsToken, events } : { events };
        const res = await this.api("POST", "/science", this.acc.token, body, true, this.getApiOptions());

        if (res.ok) {
            this.scienceFailCount = 0;
            this.scienceNextRetryAt = 0;
            let stateChanged = false;
            if (!includeLaunch) {
                this.farmMinutes += 5;
                stateChanged = true;
            }
            for (const g of this.farmGames) {
                if (!this.farmClaimedIds.has(g.id)) {
                    this.farmClaimedIds.add(g.id);
                    stateChanged = true;
                }
            }
            if (stateChanged) this.emitFarmState();
            return true;
        }

        if (res.status === 401 || res.status === 403) {
            this.scienceDisabledForAuth = true;
            this.scienceFailCount++;
            if (this.farmDelayTimer) { clearTimeout(this.farmDelayTimer); this.farmDelayTimer = null; }
            if (this.farmTimer) { clearTimeout(this.farmTimer); this.farmTimer = null; }
            this.log(`Tạm dừng /science do HTTP ${res.status} (lỗi quyền/token). Sẽ thử lại khi đổi token hoặc restart.`);
            return false;
        }

        this.scienceFailCount++;
        if (res.status === 429) {
            const backoff = Math.max(60000, Number(res.retryAfterMs) || 60000);
            this.scienceNextRetryAt = Date.now() + backoff;
            if (this.scienceFailCount === 1) {
                this.log(`Rate-limit /science (429), tạm nghỉ ${Math.ceil(backoff / 1000)}s.`);
            }
            return false;
        }

        const backoff = Math.min(30 * 60 * 1000, 60000 * Math.pow(2, Math.min(5, this.scienceFailCount - 1)));
        this.scienceNextRetryAt = Date.now() + backoff;
        if (this.scienceFailCount === 1) {
            const detail = res.data && res.data.message ? ` (${res.data.message})` : (res.error ? ` (${res.error})` : "");
            this.log(`Lỗi /science HTTP ${res.status}${detail}, backoff ${Math.ceil(backoff / 1000)}s.`);
        }
        return false;
    }

    buildPresenceActivities() {
        if (this.farmGames.length > 0) {
            const startTs = this.farmStartedAt || Date.now();
            return this.farmGames.map(g => ({
                name: g.name,
                type: 0,
                application_id: g.id,
                timestamps: { start: startTs },
            }));
        }
        return [];
    }

    rollGames() {
        this.rotateGamesNow();
    }

    sendPresence() {
        if (this.stopped || this.paused || !this.ws || this.ws.readyState !== 1) return;
        this.send({
            op: 3,
            d: {
                since: 0,
                activities: this.buildPresenceActivities(),
                status: this.acc.status || "online",
                afk: false,
            },
        });
    }

    subscribeGuild(guildId, channelId = null) {
        if (!guildId || !this.ws || this.ws.readyState !== 1) return;
        const key = `${guildId}:${channelId || "*"}`;
        if (this.subscribedGuilds.has(key)) return;
        this.subscribedGuilds.add(key);

        const sub = { typing: true, activities: true, threads: true };
        if (channelId) sub.channels = { [channelId]: [[0, 99]] };

        this.send({ op: 37, d: { subscriptions: { [guildId]: sub } } });
    }

    syncVoiceAndWatch() {
        if (this.stopped || this.paused || !this.ws || this.ws.readyState !== 1) return;
        const desired = this.getDesiredVoice();
        if (!this.inVoice || this.currentChannelId !== desired.channelId || this.currentGuildId !== desired.guildId) {
            this.stopWatchingStream();
            this.inVoice = false;
            this.streaming = false;
            this.joinVoice();
            return;
        }
        this.syncWatchStream();
    }

    syncWatchStream() {
        if (this.stopped || this.paused || !this.inVoice) {
            this.stopWatchingStream();
            return;
        }
        const w = this.getWatchConfig();
        if (!w.enabled || !w.userId || w.userId === this.userId) {
            this.stopWatchingStream();
            return;
        }
        const target = typeof this.deps.getVoiceState === "function"
            ? this.deps.getVoiceState(w.userId)
            : null;
        if (target && target.streaming && target.guildId === this.currentGuildId && target.channelId === this.currentChannelId) {
            const key = `guild:${target.guildId}:${target.channelId}:${w.userId}`;
            if (this.watchedStreamKey !== key) {
                this.stopWatchingStream();
                this.watchedStreamKey = key;
                this.send({ op: 20, d: { stream_key: key } });
                this.log(`+1 mắt xem (${w.userId})`);
            }
        } else {
            this.stopWatchingStream();
        }
    }

    stopWatchingStream() {
        if (!this.watchedStreamKey) return;
        const key = this.watchedStreamKey;
        this.watchedStreamKey = null;
        this.send({ op: 19, d: { stream_key: key } });
    }

    async sendChannelMessage(channelId, content) {
        if (!this.isOnlineReady()) return { ok: false, status: 0, retryAfterMs: 0, error: "offline" };
        const safeText = sanitizeMentions(content);
        const res = await this.api(
            "POST",
            `/channels/${channelId}/messages`,
            this.acc.token,
            { content: safeText, nonce: generateNonce(), tts: false, flags: 0 },
            true,
            this.getApiOptions()
        );
        if (res.ok) return { ok: true, status: res.status, retryAfterMs: 0 };

        if (res.status === 403 || res.status === 404) {
            this.noAccessChannels.add(channelId);
        }
        if (res.status === 429) {
            this.log(`DeadChat rate-limit 429 (chờ ${Math.ceil((res.retryAfterMs || 0) / 1000)}s)`);
        } else {
            this.log(`DeadChat lỗi HTTP ${res.status}`);
        }
        return {
            ok: false,
            status: res.status,
            retryAfterMs: Number(res.retryAfterMs) || 0,
            error: res.error || `HTTP ${res.status}`,
        };
    }

    updateConfig(newAcc) {
        const old = this.acc;
        this.acc = newAcc;
        this.accountKey = normalizeAccountKey(newAcc.name);
        this.tag = newAcc.name;

        const tokenChanged = old.token !== newAcc.token;
        const proxyChanged = old.proxy !== newAcc.proxy || old.proxyError !== newAcc.proxyError;

        if (tokenChanged || proxyChanged) {
            this.authFailed = false;
            this.scienceDisabledForAuth = false;
            this.scienceFailCount = 0;
            this.scienceNextRetryAt = 0;
            this.analyticsToken = null;
            this.lastError = null;
            this.noAccessChannels.clear();
        }

        if (this.paused) return;

        if (newAcc.proxyError) {
            this.stop(true);
            this.invalidConfig = true;
            this.lastError = `Proxy không hợp lệ: ${newAcc.proxyError}`;
            this.log(this.lastError);
            return;
        }

        if (this.invalidConfig || (tokenChanged && this.authFailed)) {
            this.start();
            return;
        }
        if (this.stopped) return;

        if (tokenChanged || proxyChanged) {
            this.connect();
            return;
        }

        const channelChanged = old.guildId !== newAcc.guildId || old.channelId !== newAcc.channelId;
        const voiceStateChanged = old.selfMute !== newAcc.selfMute || old.selfDeaf !== newAcc.selfDeaf || old.selfVideo !== newAcc.selfVideo;
        const streamChanged = old.stream !== newAcc.stream;
        const statusChanged = old.status !== newAcc.status;
        const farmChanged = old.farmGameTime !== newAcc.farmGameTime
            || old.gameSlots !== newAcc.gameSlots
            || old.rotateGameHours !== newAcc.rotateGameHours;

        if (farmChanged) {
            if (newAcc.farmGameTime) {
                this.startGameFarming();
            } else {
                this.clearFarmTimers();
                this.farmGames = [];
                this.sendPresence();
            }
        } else if (statusChanged) {
            this.sendPresence();
        }

        if (channelChanged) {
            this.syncVoiceAndWatch();
        } else if (voiceStateChanged) {
            this.joinVoice();
        }

        if (!channelChanged && streamChanged) {
            if (newAcc.stream && this.inVoice && !this.streaming) {
                this.streamBlockedUntil = 0;
                this.streamDeleteTimestamps = [];
                this.scheduleStream(1500);
            } else if (!newAcc.stream && this.streaming && this.streamKey) {
                this.send({ op: 19, d: { stream_key: this.streamKey } });
                this.streaming = false;
            }
        }
    }

    cleanupSocket(sendClose = false, leaveVoiceFirst = false) {
        if (!this.ws) return Promise.resolve();
        const oldWs = this.ws;
        this.ws = null;
        this.connectionEpoch++;
        oldWs.onopen = null;
        oldWs.onmessage = null;
        oldWs.onerror = null;
        oldWs.onclose = null;

        if (leaveVoiceFirst && oldWs.readyState === 1) {
            const guildId = this.currentGuildId || this.acc.guildId;
            try {
                if (this.watchedStreamKey) {
                    oldWs.send(JSON.stringify({ op: 19, d: { stream_key: this.watchedStreamKey } }));
                }
                if (guildId) {
                    oldWs.send(JSON.stringify({
                        op: 4,
                        d: { guild_id: guildId, channel_id: null, self_mute: false, self_deaf: false, self_video: false },
                    }));
                }
            } catch (_) { }

            const leavePromise = new Promise(resolve => {
                let settled = false;
                let closeTimer = null;
                let capTimer = null;

                const done = () => {
                    if (settled) return;
                    settled = true;
                    if (closeTimer) { clearTimeout(closeTimer); this.closeTimers.delete(closeTimer); closeTimer = null; }
                    if (capTimer) { clearTimeout(capTimer); this.closeTimers.delete(capTimer); capTimer = null; }
                    this.pendingLeavePromises.delete(leavePromise);
                    resolve();
                };

                try {
                    if (typeof oldWs.addEventListener === "function") {
                        oldWs.addEventListener("close", done, { once: true });
                    } else if (typeof oldWs.once === "function") {
                        oldWs.once("close", done);
                    }
                } catch (_) { }

                closeTimer = setTimeout(() => {
                    this.closeTimers.delete(closeTimer);
                    try {
                        if (oldWs.readyState === 0 || oldWs.readyState === 1) oldWs.close(1000, "leave");
                    } catch (_) { }
                    if (oldWs.readyState === 3) done();
                }, 150);
                this.closeTimers.add(closeTimer);

                capTimer = setTimeout(() => {
                    this.closeTimers.delete(capTimer);
                    try {
                        if (oldWs.readyState !== 3) {
                            if (typeof oldWs.terminate === "function") oldWs.terminate();
                            else oldWs.close();
                        }
                    } catch (_) { }
                    done();
                }, 400);
                this.closeTimers.add(capTimer);
            });

            this.pendingLeavePromises.add(leavePromise);
            return leavePromise;
        }

        try {
            if (sendClose) oldWs.close(1000, "manual stop");
            else if (typeof oldWs.terminate === "function") oldWs.terminate();
            else oldWs.close();
        } catch (_) { }
        return Promise.resolve();
    }

    async flushPendingLeaves() {
        if (this.pendingLeavePromises.size === 0) return;
        await Promise.allSettled([...this.pendingLeavePromises]);
    }

    clearTimers() {
        if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
        if (this.connectTimer) { clearTimeout(this.connectTimer); this.connectTimer = null; }
        if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
        if (this.rejoinTimer) { clearTimeout(this.rejoinTimer); this.rejoinTimer = null; }
        if (this.streamTimer) { clearTimeout(this.streamTimer); this.streamTimer = null; }
        this.clearFarmTimers();
    }

    startConnectTimeout(stageLabel) {
        if (this.connectTimer) clearTimeout(this.connectTimer);
        if (this.connectTimeoutMs <= 0) return;
        this.connectTimer = setTimeout(() => {
            this.connectTimer = null;
            if (this.stopped || this.paused) return;
            this.log(`Quá thời gian chờ ${stageLabel} từ Gateway, thử kết nối lại.`);
            this.clearTimers();
            this.cleanupSocket(false, false);
            this.inVoice = false;
            this.streaming = false;
            this.watchedStreamKey = null;
            this.scheduleReconnect();
        }, this.connectTimeoutMs);
    }

    send(payload) {
        if (!this.ws || this.ws.readyState !== 1) return false;
        try {
            this.ws.send(JSON.stringify(payload));
            return true;
        } catch (_) {
            return false;
        }
    }

    connect() {
        if (this.stopped || this.paused) return;
        this.clearTimers();
        this.cleanupSocket(false, false);
        this.inVoice = false;
        this.streaming = false;
        this.watchedStreamKey = null;
        this.subscribedGuilds.clear();
        this.ackReceived = true;

        if (this.acc.proxy && this.WebSocketImpl === globalThis.WebSocket) {
            this.stopped = true;
            this.invalidConfig = true;
            this.lastError = "Proxy yêu cầu thư viện 'ws'.";
            this.log(this.lastError);
            return;
        }

        const wsOpts = {};
        if (this.acc.proxy) {
            try {
                wsOpts.agent = createProxyAgent(this.acc.proxy, { protocol: "https:" });
            } catch (err) {
                this.lastError = `Lỗi proxy: ${err.message}`;
                this.log(this.lastError);
                this.scheduleReconnect();
                return;
            }
        }

        try {
            this.ws = Object.keys(wsOpts).length > 0
                ? new this.WebSocketImpl(this.gatewayUrl, wsOpts)
                : new this.WebSocketImpl(this.gatewayUrl);
        } catch (err) {
            this.lastError = `Lỗi WS: ${err.message}`;
            this.log(this.lastError);
            this.scheduleReconnect();
            return;
        }

        const currentWs = this.ws;
        const epoch = this.connectionEpoch;
        this.startConnectTimeout("HELLO");

        currentWs.onmessage = async event => {
            if (this.ws !== currentWs || this.connectionEpoch !== epoch) return;
            let text;
            try {
                text = await decodeWsData(event && event.data !== undefined ? event.data : event);
            } catch (_) {
                return;
            }
            if (this.ws !== currentWs || this.connectionEpoch !== epoch) return;

            let data;
            try {
                data = JSON.parse(text);
            } catch (_) {
                return;
            }
            this.handlePacket(data);
        };

        currentWs.onerror = () => { };

        currentWs.onclose = event => {
            if (this.ws !== currentWs) return;
            this.clearTimers();
            this.ws = null;
            this.inVoice = false;
            this.streaming = false;
            this.watchedStreamKey = null;
            const code = event ? event.code : 0;

            if (code === 4004) {
                this.lastError = "Token lỗi (4004).";
                this.log(`Token lỗi (4004) [${maskToken(this.acc.token)}]`);
                this.stopped = true;
                this.authFailed = true;
                return;
            }

            if (!this.stopped && !this.paused) {
                this.log(`Mất kết nối (${code}), thử lại sau ${Math.round(this.retryDelay / 1000)}s`);
                this.scheduleReconnect();
            }
        };
    }

    scheduleReconnect() {
        if (this.stopped || this.paused || this.reconnectTimer) return;
        const wait = this.retryDelay;
        this.retryDelay = Math.min(60000, Math.floor(this.retryDelay * 1.5));
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
        }, wait);
    }

    logOnlineOnce() {
        if (this.loggedReadySummary) return;
        this.loggedReadySummary = true;
        const liveStr = this.streaming ? "+LIVE" : "";
        const gameStr = this.farmGames.length > 0 ? `${this.farmGames.length} game` : "0 game";
        const proxyStr = this.acc.proxy ? " | proxy" : "";
        this.log(`OK @${this.username} | Voice${liveStr} | ${gameStr}${proxyStr}`);
    }

    handlePacket(packet) {
        if (!packet || typeof packet !== "object") return;
        const { op, t, d, s } = packet;
        if (s !== null && s !== undefined) this.seq = s;

        if (op === 10) {
            const interval = d && d.heartbeat_interval ? d.heartbeat_interval : 41250;
            this.startConnectTimeout("READY");
            this.startHeartbeat(interval);
            this.identify();
            return;
        }

        if (op === 11) {
            this.ackReceived = true;
            return;
        }

        if (op === 1) {
            this.send({ op: 1, d: this.seq });
            return;
        }

        if (op === 7 || op === 9) {
            if (op === 9) this.seq = null;
            this.clearTimers();
            this.cleanupSocket(false, false);
            this.inVoice = false;
            this.streaming = false;
            this.watchedStreamKey = null;
            this.scheduleReconnect();
            return;
        }

        if (op !== 0) return;

        if (t === "READY") {
            if (this.connectTimer) { clearTimeout(this.connectTimer); this.connectTimer = null; }
            this.retryDelay = 5000;
            this.authFailed = false;
            this.lastError = null;
            this.sessionId = d && d.session_id ? d.session_id : null;
            this.analyticsToken = d && d.analytics_token ? d.analytics_token : null;
            this.userId = d && d.user ? d.user.id : null;
            this.username = d && d.user ? d.user.username : null;
            this.guildIds.clear();

            const dc = this.getDeadChatConfig();
            const dcChan = dc.enabled ? dc.channelId : "";

            if (d && Array.isArray(d.guilds)) {
                for (const g of d.guilds) {
                    if (!g || !g.id) continue;
                    const gId = String(g.id);
                    this.guildIds.add(gId);
                    if (Array.isArray(g.voice_states) && typeof this.deps.onVoiceState === "function") {
                        for (const vs of g.voice_states) {
                            this.deps.onVoiceState(gId, vs.user_id, vs.channel_id, vs.self_stream);
                        }
                    }
                    if (dcChan && Array.isArray(g.channels)) {
                        for (const ch of g.channels) {
                            if (ch && String(ch.id) === dcChan) {
                                if (typeof this.deps.onDeadChatGuildResolved === "function") {
                                    this.deps.onDeadChatGuildResolved(dcChan, gId);
                                }
                                this.subscribeGuild(gId, dcChan);
                            }
                        }
                    }
                }
            }

            if (this.acc.guildId) this.subscribeGuild(this.acc.guildId);

            this.startGameFarming();
            this.joinVoice();
            if (typeof this.deps.onReadyResolveDeadChat === "function") {
                this.deps.onReadyResolveDeadChat();
            }
            return;
        }

        if (t === "READY_SUPPLEMENTAL" && d && Array.isArray(d.guilds)) {
            if (typeof this.deps.onVoiceState === "function") {
                for (const g of d.guilds) {
                    if (g && g.id && Array.isArray(g.voice_states)) {
                        for (const vs of g.voice_states) {
                            this.deps.onVoiceState(g.id, vs.user_id, vs.channel_id, vs.self_stream);
                        }
                    }
                }
            }
            return;
        }

        if (t === "GUILD_CREATE" && d && d.id) {
            const gId = String(d.id);
            this.guildIds.add(gId);
            if (Array.isArray(d.voice_states) && typeof this.deps.onVoiceState === "function") {
                for (const vs of d.voice_states) {
                    this.deps.onVoiceState(gId, vs.user_id, vs.channel_id, vs.self_stream);
                }
            }
            return;
        }

        if (t === "VOICE_STATE_UPDATE" && d) {
            if (typeof this.deps.onVoiceState === "function") {
                this.deps.onVoiceState(d.guild_id, d.user_id, d.channel_id, d.self_stream);
            }

            if (d.user_id === this.userId) {
                const desired = this.getDesiredVoice();
                if (d.channel_id === desired.channelId && d.guild_id === desired.guildId) {
                    if (this.rejoinTimer) {
                        clearTimeout(this.rejoinTimer);
                        this.rejoinTimer = null;
                    }
                    this.currentGuildId = d.guild_id;
                    this.currentChannelId = d.channel_id;
                    if (!this.inVoice) {
                        this.inVoice = true;
                        if (this.acc.stream) this.scheduleStream(2500);
                        else this.logOnlineOnce();
                    }
                    this.syncWatchStream();
                } else {
                    this.inVoice = false;
                    this.streaming = false;
                    this.watchedStreamKey = null;
                    this.currentGuildId = d.guild_id || null;
                    this.currentChannelId = d.channel_id || null;
                    if (!this.stopped && !this.paused && !this.rejoinTimer) {
                        this.rejoinTimer = setTimeout(() => {
                            this.rejoinTimer = null;
                            this.joinVoice();
                        }, 5000);
                    }
                }
            }
            return;
        }

        if (t === "MESSAGE_CREATE" && d) {
            if (typeof this.deps.onMessage === "function") {
                this.deps.onMessage(d);
            }
            return;
        }

        if (t === "STREAM_CREATE" && d && d.stream_key) {
            if (this.userId && d.stream_key.endsWith(":" + this.userId)) {
                this.streamKey = d.stream_key;
                this.streaming = true;
                this.send({ op: 22, d: { stream_key: this.streamKey, paused: false } });
                this.logOnlineOnce();
            }
            return;
        }

        if (t === "STREAM_DELETE" && d && d.stream_key) {
            if (this.userId && d.stream_key.endsWith(":" + this.userId)) {
                this.streaming = false;
                if (this.inVoice && this.acc.stream && !this.stopped && !this.paused) {
                    const now = Date.now();
                    this.streamDeleteTimestamps = this.streamDeleteTimestamps.filter(ts => (now - ts) < this.streamDeleteWindowMs);
                    this.streamDeleteTimestamps.push(now);

                    if (this.streamDeleteTimestamps.length >= this.streamDeleteMaxRetries) {
                        const cnt = this.streamDeleteTimestamps.length;
                        this.streamDeleteTimestamps = [];
                        this.streamBlockedUntil = now + this.streamDeleteBackoffMs;
                        const mins = Math.round(this.streamDeleteBackoffMs / 60000);
                        this.log(`STREAM_DELETE lặp ${cnt} lần liên tiếp — tạm nghỉ op:18 trong ${mins}p.`);
                        this.scheduleStream(this.streamDeleteBackoffMs);
                    } else {
                        this.scheduleStream(5000);
                    }
                }
            }
            if (this.watchedStreamKey === d.stream_key) {
                this.watchedStreamKey = null;
            }
        }
    }

    startHeartbeat(interval) {
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.ackReceived = true;
        this.heartbeatTimer = setInterval(() => {
            if (!this.ackReceived) {
                this.clearTimers();
                this.cleanupSocket(false, false);
                this.inVoice = false;
                this.streaming = false;
                this.watchedStreamKey = null;
                this.scheduleReconnect();
                return;
            }
            this.ackReceived = false;
            this.send({ op: 1, d: this.seq });
        }, interval);
    }

    identify() {
        this.send({
            op: 2,
            d: {
                token: this.acc.token,
                capabilities: 0,
                properties: {
                    os: "Windows",
                    browser: "Discord Client",
                    device: "",
                    system_locale: "vi",
                    release_channel: "stable",
                    client_version: SUPER_PROPS_OBJ.client_version,
                },
                presence: {
                    status: this.acc.status || "online",
                    since: 0,
                    activities: this.buildPresenceActivities(),
                    afk: false,
                },
                compress: false,
            },
        });
    }

    joinVoice() {
        if (this.stopped || this.paused || !this.ws || this.ws.readyState !== 1) return;
        const desired = this.getDesiredVoice();
        this.send({
            op: 4,
            d: {
                guild_id: desired.guildId,
                channel_id: desired.channelId,
                self_mute: Boolean(this.acc.selfMute),
                self_deaf: Boolean(this.acc.selfDeaf),
                self_video: Boolean(this.acc.selfVideo),
            },
        });
    }

    scheduleStream(delayMs) {
        if (this.streamTimer) clearTimeout(this.streamTimer);
        this.streamTimer = setTimeout(() => {
            this.streamTimer = null;
            this.startStream();
        }, delayMs);
    }

    startStream() {
        if (this.stopped || this.paused || !this.inVoice || !this.acc.stream) return;
        if (Date.now() < this.streamBlockedUntil) {
            this.scheduleStream(Math.max(1000, this.streamBlockedUntil - Date.now()));
            return;
        }
        const desired = this.getDesiredVoice();
        this.send({
            op: 18,
            d: {
                type: "guild",
                guild_id: desired.guildId,
                channel_id: desired.channelId,
                preferred_region: null,
            },
        });
    }

    rejoinNow() {
        if (this.stopped || this.paused) return false;
        this.streamBlockedUntil = 0;
        this.streamDeleteTimestamps = [];
        this.joinVoice();
        if (this.acc.stream && !this.streaming) this.scheduleStream(2500);
        return true;
    }

    activityLabel() {
        if (this.farmGames.length === 0) return this.acc.farmGameTime ? "Đang chọn game..." : "Tắt game";
        const first = this.farmGames[0].name;
        const extra = this.farmGames.length > 1 ? ` +${this.farmGames.length - 1}` : "";
        return `${first}${extra} (${(this.farmMinutes / 60).toFixed(1)}h)`;
    }

    toJSON() {
        return {
            name: this.tag,
            username: this.username || null,
            userId: this.userId || null,
            tokenMask: maskToken(this.acc.token),
            guildId: this.acc.guildId,
            channelId: this.currentChannelId || this.acc.channelId,
            selfMute: Boolean(this.acc.selfMute),
            selfDeaf: Boolean(this.acc.selfDeaf),
            selfVideo: Boolean(this.acc.selfVideo),
            stream: Boolean(this.acc.stream),
            gameSlots: Number(this.acc.gameSlots) || 3,
            rotateGameHours: Number(this.acc.rotateGameHours) || 6,
            hasProxy: Boolean(this.acc.proxy),
            proxyMasked: this.acc.proxy ? maskProxyUrl(this.acc.proxy) : (this.acc.proxyMasked || ""),
            proxyError: this.acc.proxyError || null,
            inVoice: this.inVoice,
            streaming: this.streaming,
            watching: Boolean(this.watchedStreamKey),
            paused: this.paused,
            resumeInMins: this.resumeAt ? Math.max(1, Math.ceil((this.resumeAt - Date.now()) / 60000)) : 0,
            stopped: this.stopped,
            running: this.isRunning(),
            authFailed: this.authFailed,
            invalidConfig: this.invalidConfig,
            lastError: this.lastError,
            scienceDisabled: this.scienceDisabledForAuth,
            farmGameTime: Boolean(this.acc.farmGameTime),
            farmHours: Number((this.farmMinutes / 60).toFixed(2)),
            claimedGamesCount: this.farmClaimedIds.size,
            activity: this.activityLabel(),
            games: this.farmGames.map(g => g.name),
            status: this.acc.status,
            guildsCount: this.guildIds.size,
        };
    }

    statusLine() {
        const user = this.username ? `@${this.username}` : "?";
        if (this.paused) {
            const left = this.resumeAt ? ` (${Math.max(1, Math.ceil((this.resumeAt - Date.now()) / 60000))}p)` : "";
            return `${this.tag} (${user}) | PAUSE${left}`;
        }
        if (this.authFailed) return `${this.tag} | LỖI TOKEN [${maskToken(this.acc.token)}]`;
        if (this.invalidConfig) return `${this.tag} | LỖI CẤU HÌNH (${this.lastError || "?"})`;
        const v = this.stopped ? "OFF" : (this.inVoice ? (this.streaming ? "Voice+LIVE" : "Voice") : "Chờ voice");
        const eye = this.watchedStreamKey ? " +Eye" : "";
        const prx = this.acc.proxy ? " | proxy" : "";
        return `${this.tag} (${user}) | ${v}${eye}${prx} | ${this.activityLabel()}`;
    }
}

module.exports = {
    VoiceStreamClient,
    decodeWsData,
};
