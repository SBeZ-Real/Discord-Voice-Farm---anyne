"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const EventEmitter = require("node:events");

const utils = require("../core/utils");
const config = require("../core/config");
const { VoiceStreamClient, decodeWsData } = require("../core/client");
const { FarmManager } = require("../core/manager");

const tempDirs = [];

function makeTempDir() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dvf-core-test-"));
    tempDirs.push(dir);
    return dir;
}

afterEach(() => {
    while (tempDirs.length > 0) {
        fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
});

class FakeWebSocket extends EventEmitter {
    constructor(url, opts) {
        super();
        this.url = url;
        this.opts = opts;
        this.readyState = 1;
        this.sent = [];
        this.closed = false;
        this.terminated = false;
    }
    send(data) {
        this.sent.push(JSON.parse(data));
    }
    close() {
        this.closed = true;
        this.readyState = 3;
        this.emit("close", { code: 1000 });
        if (typeof this.onclose === "function") this.onclose({ code: 1000 });
    }
    terminate() {
        this.terminated = true;
        this.readyState = 3;
    }
}

const TOKEN_A = ["fake-user-id-a", "test", "dummy-signature-1"].join(".");
const TOKEN_B = ["fake-user-id-b", "test", "dummy-signature-2"].join(".");

describe("core/utils.js", () => {
    it("cleans, masks, and validates tokens", () => {
        assert.equal(utils.cleanToken(`  "Bearer ${TOKEN_A}\u200B"  `), TOKEN_A);
        assert.equal(utils.cleanToken(`Bot ${TOKEN_A}`), TOKEN_A);
        const masked = utils.maskToken(TOKEN_A);
        assert.equal(masked.includes(TOKEN_A), false);
        assert.match(masked, /\.\.\./);
        assert.equal(utils.maskToken(""), "(rỗng)");

        assert.equal(utils.isTokenFormatValid(TOKEN_A), true);
        assert.equal(utils.isTokenFormatValid("mfa.abcdefghijklmnopqrstuvwxyz123456"), true);
        assert.equal(utils.isTokenFormatValid("DAN_TOKEN_ACC_1_VAO_DAY"), false);
        assert.equal(utils.isTokenFormatValid("not-three-parts"), false);
        assert.equal(utils.isTokenFormatValid(""), false);
    });

    it("extracts snowflakes, sanitizes mentions, compares safely, and validates proxy URLs", () => {
        assert.equal(utils.extractSnowflake("https://discord.com/channels/123456789012345678/987654321098765432"), "987654321098765432");
        assert.equal(utils.extractSnowflake("ID_SERVER_DISCORD"), "");
        assert.equal(utils.extractSnowflake("abc"), "");

        const sanitized = utils.sanitizeMentions("Hello @everyone and @here and <@&123456789012345678>!");
        assert.equal(sanitized.includes("@everyone"), false);
        assert.equal(sanitized.includes("@here"), false);
        assert.equal(sanitized.includes("<@&123456789012345678>"), false);
        assert.match(sanitized, /@role/);

        assert.equal(utils.safeCompare("secret-pass", "secret-pass"), true);
        assert.equal(utils.safeCompare("secret-pass", "wrong-pass"), false);
        assert.equal(utils.safeCompare("short", "much-longer-string"), false);
        assert.equal(utils.safeCompare("abc", null), false);

        assert.equal(utils.validateProxyUrl("socks5://user:pass@127.0.0.1:1080").ok, true);
        assert.equal(utils.validateProxyUrl("http://127.0.0.1:8080").ok, true);
        assert.equal(utils.validateProxyUrl("bad://127.0.0.1:8080").ok, false);
        assert.equal(utils.parseProxyUrl("http://u:p@127.0.0.1:8080").masked, "http://***@127.0.0.1:8080");
    });
});

describe("core/config.js", () => {
    it("performs atomic save, creates backup, and recovers from corrupt JSON", () => {
        const dir = makeTempDir();
        const file = path.join(dir, "accounts.json");
        const bak = path.join(dir, "accounts.bak.json");

        const cfg1 = config.normalizeFullConfig({
            web: { host: "127.0.0.1", port: 9000, password: "password123" },
            defaults: { guildId: "123456789012345678", channelId: "234567890123456789" },
            accounts: [{ name: "Acc1", token: TOKEN_A, proxy: "http://u:p@127.0.0.1:8080" }],
        });
        config.saveConfig(cfg1, file, { backupFile: bak });
        assert.ok(fs.existsSync(file));

        // Second save creates backup containing cfg1
        const cfg2 = config.normalizeFullConfig({
            ...cfg1,
            accounts: [{ name: "Acc1", token: TOKEN_B }],
        });
        config.saveConfig(cfg2, file, { backupFile: bak });
        assert.ok(fs.existsSync(bak));

        // Verify no leftover .tmp files
        const leftovers = fs.readdirSync(dir).filter((n) => n.endsWith(".tmp"));
        assert.deepEqual(leftovers, []);

        // Corrupt primary file and verify backup recovery
        fs.writeFileSync(file, "{broken json!!!", "utf8");
        const logs = [];
        const recovered = config.loadConfig(file, {
            backupFile: bak,
            onLog: (tag, msg) => logs.push(`${tag}:${msg}`),
        });
        assert.ok(recovered);
        assert.equal(recovered.accounts[0].token, TOKEN_A);
        assert.ok(logs.some((l) => l.includes("backup")));
    });

    it("normalizes account with valid and invalid proxy and persists farmClaimedIds", () => {
        const dir = makeTempDir();
        const stateFile = path.join(dir, "farm_state.json");

        const accGood = config.normalizeAccount(
            { name: "Main", token: `Bearer ${TOKEN_A}`, proxy: "socks5://u:p@127.0.0.1:1080", gameSlots: 99 },
            { guildId: "123456789012345678", channelId: "234567890123456789", gameSlots: 2, farmGameTime: true }
        );
        assert.equal(accGood.token, TOKEN_A);
        assert.equal(accGood.proxy, "socks5://u:p@127.0.0.1:1080");
        assert.equal(accGood.proxyMasked, "socks5://***@127.0.0.1:1080");
        assert.equal(accGood.proxyError, null);
        assert.equal(accGood.gameSlots, 5);

        const accBad = config.normalizeAccount(
            { name: "BadProxy", token: TOKEN_B, proxy: "ftp://127.0.0.1:21" },
            { guildId: "123456789012345678", channelId: "234567890123456789" }
        );
        assert.equal(accBad.proxy, "");
        assert.ok(accBad.proxyError);

        config.saveFarmState({
            accounts: {
                main: { claimedIds: ["1", "2", "2", "3"], farmMinutes: 45 },
            },
        }, stateFile);
        const loaded = config.loadFarmState(stateFile);
        assert.deepEqual(loaded.accounts.main.claimedIds, ["1", "2", "3"]);
        assert.equal(loaded.accounts.main.farmMinutes, 45);
    });
});

describe("core/client.js VoiceStreamClient", () => {
    it("preserves paused, resumeAt, farmMinutes, and farmClaimedIds across token swap", () => {
        const acc1 = config.normalizeAccount({
            name: "Acc1",
            token: TOKEN_A,
            guildId: "123456789012345678",
            channelId: "234567890123456789",
            stream: false,
            farmGameTime: true,
        });
        const client = new VoiceStreamClient(acc1, {
            WebSocketImpl: FakeWebSocket,
            initialFarmState: { claimedIds: ["101", "102"], farmMinutes: 120 },
            onLog() {},
        });
        client.ws = new FakeWebSocket("wss://mock");
        client.pause(30);
        const savedResumeAt = client.resumeAt;
        assert.equal(client.paused, true);
        assert.ok(savedResumeAt > Date.now());

        const acc2 = { ...acc1, token: TOKEN_B };
        client.updateConfig(acc2);

        assert.equal(client.paused, true);
        assert.equal(client.resumeAt, savedResumeAt);
        assert.equal(client.farmMinutes, 120);
        assert.deepEqual([...client.farmClaimedIds], ["101", "102"]);
        client.clearResumeTimer();
    });

    it("stops /science on 401/403 and logs once", async () => {
        let calls = 0;
        const logs = [];
        const acc = config.normalizeAccount({
            name: "AccSci",
            token: TOKEN_A,
            guildId: "123456789012345678",
            channelId: "234567890123456789",
            farmGameTime: true,
        });
        const client = new VoiceStreamClient(acc, {
            WebSocketImpl: FakeWebSocket,
            discordApi: async () => {
                calls++;
                return { ok: false, status: 403, data: { message: "Forbidden" } };
            },
            onLog: (_tag, msg) => logs.push(msg),
        });
        client.farmGames = [{ id: "1", name: "TestGame", exe: "test.exe" }];

        const first = await client.sendFarmScience(true);
        assert.equal(first, false);
        assert.equal(client.scienceDisabledForAuth, true);

        const second = await client.sendFarmScience(false);
        assert.equal(second, false);
        assert.equal(calls, 1);
        assert.equal(logs.filter((l) => l.includes("HTTP 403")).length, 1);
    });

    it("caps op:18 retries on repeated STREAM_DELETE", () => {
        const logs = [];
        const acc = config.normalizeAccount({
            name: "AccStream",
            token: TOKEN_A,
            guildId: "123456789012345678",
            channelId: "234567890123456789",
            stream: true,
            farmGameTime: false,
        });
        const client = new VoiceStreamClient(acc, {
            WebSocketImpl: FakeWebSocket,
            streamDeleteMaxRetries: 3,
            streamDeleteWindowMs: 120000,
            streamDeleteBackoffMs: 300000,
            onLog: (_tag, msg) => logs.push(msg),
        });
        client.userId = "999999999999999999";
        client.inVoice = true;
        client.streaming = true;
        client.ws = new FakeWebSocket("wss://mock");

        const packet = { op: 0, t: "STREAM_DELETE", d: { stream_key: "guild:1:2:999999999999999999" } };
        client.handlePacket(packet);
        assert.equal(client.streamBlockedUntil, 0);
        client.handlePacket(packet);
        assert.equal(client.streamBlockedUntil, 0);
        client.handlePacket(packet);
        assert.ok(client.streamBlockedUntil > Date.now() + 200000);
        assert.ok(logs.some((l) => l.includes("STREAM_DELETE")));

        // Verify startStream respects streamBlockedUntil and doesn't emit op:18
        client.startStream();
        assert.equal(client.ws.sent.filter((p) => p.op === 18).length, 0);
        client.clearTimers();
    });

    it("decodes native WebSocket ArrayBuffer/TypedArray/Blob payloads cleanly", async () => {
        const payload = JSON.stringify({ op: 11, msg: "héllo" });
        const buf = Buffer.from(payload, "utf8");
        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        const u8 = new Uint8Array(buf);
        const blob = new Blob([payload], { type: "application/json" });

        assert.equal(await decodeWsData(payload), payload);
        assert.equal(await decodeWsData(buf), payload);
        assert.equal(await decodeWsData(ab), payload);
        assert.equal(await decodeWsData(u8), payload);
        assert.equal(await decodeWsData(blob), payload);
    });
});

describe("core/manager.js DeadChat correctness", () => {
    it("does NOT fall back outside resolved guild and only increments rounds when sentOk > 0", async () => {
        const dir = makeTempDir();
        const manager = new FarmManager({
            accountsFile: path.join(dir, "accounts.json"),
            enableWeb: false,
            silentConsole: true,
            startDelayMs: 0,
            WebSocketImpl: FakeWebSocket,
        });

        const makeMockClient = (name, guildId, sendResult) => {
            const acc = config.normalizeAccount({
                name,
                token: name === "A" ? TOKEN_A : TOKEN_B,
                guildId,
                channelId: "234567890123456789",
            });
            const c = new VoiceStreamClient(acc, { WebSocketImpl: FakeWebSocket, onLog() {} });
            c.userId = name === "A" ? "111111111111111111" : "222222222222222222";
            c.ws = new FakeWebSocket("wss://mock");
            c.guildIds.add(guildId);
            c.sendChannelMessage = async () => sendResult;
            return c;
        };

        const cOther = makeMockClient("A", "999999999999999999", { ok: true, status: 200, retryAfterMs: 0 });
        manager.clientsMap.set("a", cOther);
        manager.globalConfig.deadChat = {
            enabled: true,
            channelId: "555555555555555555",
            intervalMinutes: 30,
            message: "test",
            staggerMs: 100,
            ignoreBots: true,
        };
        manager.resolvedChannelGuilds.set("555555555555555555", "123456789012345678");

        // No client is in guild 123456789012345678 -> must return empty (NO fallback to cOther)
        const eligible1 = manager.getEligibleClientsForChannel("555555555555555555");
        assert.equal(eligible1.length, 0);

        const resFailNoEligible = await manager.triggerDeadChatBroadcast(true);
        assert.equal(resFailNoEligible.ok, false);
        assert.equal(manager.stats.deadChatRounds, 0);
        assert.equal(manager.deadChatState.lastSentAt, 0);

        // Add client in target guild that fails sending -> round & lastSentAt must NOT increment
        const cTargetFail = makeMockClient("B", "123456789012345678", { ok: false, status: 429, retryAfterMs: 45000 });
        manager.clientsMap.set("b", cTargetFail);
        const resFailSend = await manager.triggerDeadChatBroadcast(true);
        assert.equal(resFailSend.ok, false);
        assert.equal(resFailSend.sentOk, 0);
        assert.equal(manager.stats.deadChatRounds, 0);
        assert.equal(manager.deadChatState.lastSentAt, 0);
        assert.ok(manager.deadChatState.nextRetryAt > Date.now() + 40000);

        // Now sending succeeds -> round increments to 1 and lastSentAt is set
        cTargetFail.sendChannelMessage = async () => ({ ok: true, status: 200, retryAfterMs: 0 });
        const resOk = await manager.triggerDeadChatBroadcast(true);
        assert.equal(resOk.ok, true);
        assert.equal(resOk.sentOk, 1);
        assert.equal(manager.stats.deadChatRounds, 1);
        assert.ok(manager.deadChatState.lastSentAt > 0);
    });
});
