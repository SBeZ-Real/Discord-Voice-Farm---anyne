"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const readline = require("readline");
const { spawn, spawnSync } = require("child_process");

const DEFAULT_PORT = 25885;
const DEFAULT_MAX_LOG_BYTES = 5 * 1024 * 1024;
const DEFAULT_LOG_BACKUPS = 3;

function parseCliArgs(argv = process.argv.slice(2)) {
    const out = {
        noOpen: false,
        headless: false,
        noWeb: false,
        host: "",
        port: 0,
        logFile: "",
        help: false,
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = String(argv[i] || "");
        if (arg === "--no-open") out.noOpen = true;
        else if (arg === "--headless") {
            out.headless = true;
            out.noOpen = true;
        } else if (arg === "--no-web") out.noWeb = true;
        else if (arg === "--help" || arg === "-h") out.help = true;
        else if (arg.startsWith("--host=")) out.host = arg.slice(7).trim();
        else if (arg === "--host" && argv[i + 1]) out.host = String(argv[++i]).trim();
        else if (arg.startsWith("--port=")) out.port = normalizePort(arg.slice(7));
        else if (arg === "--port" && argv[i + 1]) out.port = normalizePort(argv[++i]);
        else if (arg.startsWith("--log-file=")) out.logFile = arg.slice(11).trim();
        else if (arg === "--log-file" && argv[i + 1]) out.logFile = String(argv[++i]).trim();
    }

    return out;
}

function normalizePort(raw, fallback = 0) {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 65535) return fallback;
    return n;
}

function isLocalHost(host) {
    const h = String(host || "").trim().toLowerCase();
    return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]";
}

function isPublicHost(host) {
    const h = String(host || "").trim().toLowerCase();
    return h === "0.0.0.0" || h === "::" || h === "[::]";
}

function isSafeHttpUrl(url) {
    try {
        const parsed = new URL(String(url || ""));
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_) {
        return false;
    }
}

function loadConfigSafe(rootDir) {
    try {
        const configMod = require(path.join(rootDir, "core", "config.js"));
        if (typeof configMod.loadConfig === "function") {
            const cfg = configMod.loadConfig();
            if (cfg && typeof cfg === "object") return cfg;
        }
    } catch (_) {
        // Fallback to reading accounts.json directly if core/config is unavailable or fails.
    }
    try {
        const filePath = path.join(rootDir, "accounts.json");
        if (!fs.existsSync(filePath)) return null;
        return JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch (_) {
        return null;
    }
}

function getBrowserUrl(host, port) {
    const safePort = normalizePort(port, DEFAULT_PORT);
    const targetHost = isPublicHost(host) || !host ? "127.0.0.1" : host;
    const formattedHost = targetHost.includes(":") && !targetHost.startsWith("[")
        ? `[${targetHost}]`
        : targetHost;
    return `http://${formattedHost}:${safePort}`;
}

function hasCommand(cmd) {
    const checker = process.platform === "win32" ? "where" : "which";
    try {
        const res = spawnSync(checker, [cmd], { stdio: "ignore", windowsHide: true });
        return res.status === 0;
    } catch (_) {
        return false;
    }
}

function openBrowser(url, platform = process.platform) {
    if (!isSafeHttpUrl(url)) return false;
    try {
        let child;
        if (platform === "termux" || platform === "android") {
            if (!hasCommand("termux-open-url")) return false;
            child = spawn("termux-open-url", [url], { detached: true, stdio: "ignore" });
        } else if (platform === "win32" || platform === "windows") {
            child = spawn("cmd.exe", ["/d", "/s", "/c", "start", "", url], {
                detached: true,
                stdio: "ignore",
                windowsHide: true,
            });
        } else if (platform === "darwin") {
            child = spawn("open", [url], { detached: true, stdio: "ignore" });
        } else {
            if (!hasCommand("xdg-open")) return false;
            child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
        }
        child.on("error", () => {});
        child.unref();
        return true;
    } catch (_) {
        return false;
    }
}

function acquireTermuxWakeLock() {
    if (!hasCommand("termux-wake-lock")) return false;
    try {
        const res = spawnSync("termux-wake-lock", [], { stdio: "ignore", timeout: 5000 });
        return res.status === 0;
    } catch (_) {
        return false;
    }
}

function releaseTermuxWakeLock() {
    if (!hasCommand("termux-wake-unlock")) return false;
    try {
        const res = spawnSync("termux-wake-unlock", [], { stdio: "ignore", timeout: 5000 });
        return res.status === 0;
    } catch (_) {
        return false;
    }
}

function rotateLogFileIfNeeded(logFile, maxBytes = DEFAULT_MAX_LOG_BYTES, maxBackups = DEFAULT_LOG_BACKUPS) {
    if (!logFile) return false;
    try {
        const resolved = path.resolve(logFile);
        const dir = path.dirname(resolved);
        fs.mkdirSync(dir, { recursive: true });
        if (!fs.existsSync(resolved)) return false;
        const stat = fs.statSync(resolved);
        if (stat.size < maxBytes) return false;

        for (let i = maxBackups; i >= 1; i--) {
            const src = i === 1 ? resolved : `${resolved}.${i - 1}`;
            const dst = `${resolved}.${i}`;
            if (fs.existsSync(src)) {
                try { fs.rmSync(dst, { force: true }); } catch (_) {}
                fs.renameSync(src, dst);
            }
        }
        return true;
    } catch (_) {
        return false;
    }
}

function appendLogLine(logFile, line, maxBytes = DEFAULT_MAX_LOG_BYTES) {
    if (!logFile) return;
    try {
        rotateLogFileIfNeeded(logFile, maxBytes);
        fs.appendFileSync(path.resolve(logFile), `${line}\n`, "utf8");
    } catch (_) {
        // Never crash runtime on log file write failures.
    }
}

function isManagedDaemonEnv(env = process.env) {
    return Boolean(
        env.pm_id !== undefined ||
        env.PM2_HOME ||
        env.INVOCATION_ID ||
        env.JOURNAL_STREAM ||
        env.SYSTEMD_EXEC_PID
    );
}

function isDesktopDisplayAvailable(env = process.env) {
    return Boolean((env.DISPLAY && env.DISPLAY.trim()) || (env.WAYLAND_DISPLAY && env.WAYLAND_DISPLAY.trim()));
}

function printStartupBanner(info = {}) {
    const plain = Boolean(info.plain);
    const title = `Discord Voice Farm v${info.version || "2.1.0"} [${info.platform || "default"}]`;
    const lines = [];

    if (plain) {
        lines.push(`=== ${title} ===`);
        if (info.url) {
            lines.push(`Web Panel: ${info.url} (bind ${info.host || "0.0.0.0"}:${info.port || DEFAULT_PORT})`);
        } else {
            lines.push("Web Panel: OFF (low-RAM / --no-web)");
        }
        if (info.accountsCount !== undefined) {
            lines.push(`Accounts: ${info.accountsCount} | Catalog: ${info.catalogCount || 0}`);
        }
        if (info.setupRequired) {
            if (info.setupCode) {
                lines.push(`Setup Required: Open Web Panel and enter one-time setupCode: ${info.setupCode}`);
            } else {
                lines.push("Setup Required: Open Web Panel to set Web password before remote changes.");
            }
        }
        if (info.sshTunnel) lines.push(`SSH Tunnel: ${info.sshTunnel}`);
        if (info.wakeLock !== undefined) {
            lines.push(`Wake-lock: ${info.wakeLock ? "ON" : "OFF (install termux-api to enable)"}`);
        }
        if (info.logFile) lines.push(`Log file: ${info.logFile}`);
        if (info.note) lines.push(info.note);
        lines.push("========================================");
        console.log(lines.join("\n"));
        return;
    }

    const inner = [title];
    if (info.url) {
        inner.push(`Web: ${info.url} (${info.host || "127.0.0.1"}:${info.port || DEFAULT_PORT})`);
    } else {
        inner.push("Web: TẮT (chế độ tiết kiệm RAM)");
    }
    if (info.accountsCount !== undefined) {
        inner.push(`Acc: ${info.accountsCount} | Kho game: ${info.catalogCount || 0}`);
    }
    if (info.setupRequired) {
        if (info.setupCode) {
            inner.push(`Thiết lập lần đầu — Mã setupCode: ${info.setupCode}`);
        } else {
            inner.push("Thiết lập lần đầu: Mở Web để đặt mật khẩu mới");
        }
    }
    if (info.sshTunnel) inner.push(`SSH Tunnel: ${info.sshTunnel}`);
    if (info.wakeLock !== undefined) {
        inner.push(`Wake-lock: ${info.wakeLock ? "BẬT" : "CHƯA CÓ (cài pkg termux-api)"}`);
    }
    if (info.logFile) inner.push(`Log file: ${info.logFile}`);
    if (info.note) inner.push(info.note);

    const width = Math.min(info.compact ? 42 : 64, Math.max(36, ...inner.map((s) => s.length)) + 2);
    const bar = "-".repeat(width);
    console.log(`+${bar}+`);
    for (const row of inner) {
        console.log(`| ${row}`);
    }
    console.log(`+${bar}+`);
}

function getSafeSnapshot(manager) {
    if (manager && typeof manager.getStatusSnapshot === "function") {
        try {
            return manager.getStatusSnapshot() || {};
        } catch (_) {
            return {};
        }
    }
    return {};
}

function formatStatusLines(snapshot, opts = {}) {
    const compact = Boolean(opts.compact);
    const accounts = Array.isArray(snapshot.accounts) ? snapshot.accounts : [];
    const lines = [];
    const header = compact
        ? `--- ${accounts.length} ACC | Voice:${accounts.filter((a) => a.inVoice).length} LIVE:${accounts.filter((a) => a.streaming).length} ---`
        : `--- TRẠNG THÁI: ${accounts.length} tài khoản (Voice: ${accounts.filter((a) => a.inVoice).length} | LIVE: ${accounts.filter((a) => a.streaming).length} | Pause: ${accounts.filter((a) => a.paused).length}) ---`;
    lines.push(header);

    if (accounts.length === 0) {
        lines.push("  (Chưa có tài khoản nào — thêm trên Web Panel hoặc accounts.json)");
    } else {
        for (const acc of accounts) {
            const name = acc.name || acc.tag || "acc";
            const state = acc.paused
                ? "PAUSE"
                : acc.stopped
                    ? "STOP"
                    : acc.authFailed
                        ? "AUTH_ERR"
                        : acc.streaming
                            ? "LIVE"
                            : acc.inVoice
                                ? "VOICE"
                                : acc.ready
                                    ? "ONLINE"
                                    : "WAIT";
            const games = Array.isArray(acc.games) && acc.games.length
                ? acc.games.length
                : Number(acc.gameCount || 0);
            const proxyTag = acc.hasProxy || acc.proxyMasked ? " [P]" : "";
            if (compact) {
                lines.push(`  [${state}] ${name}${proxyTag}${games ? ` (${games}g)` : ""}`);
            } else {
                const extra = acc.statusText ? ` | ${acc.statusText}` : (games ? ` | ${games} game` : "");
                lines.push(`  [${state.padEnd(8)}] ${name}${proxyTag}${extra}`);
            }
        }
    }

    const watch = snapshot.watch || {};
    const deadChat = snapshot.deadChat || {};
    lines.push(
        `Watch: ${watch.enabled ? (watch.userId || "ON") : "OFF"} | DeadChat: ${deadChat.enabled ? `${deadChat.intervalMinutes || 30}p` : "OFF"}`
    );
    return lines;
}

function createShutdownHandler(cleanupFn, opts = {}) {
    let shuttingDown = false;
    const timeoutMs = Number(opts.timeoutMs) || 3500;
    return async function shutdown(reason = "exit") {
        if (shuttingDown) return;
        shuttingDown = true;
        const timer = setTimeout(() => {
            process.exit(0);
        }, timeoutMs);
        if (typeof timer.unref === "function") timer.unref();
        try {
            await cleanupFn(reason);
        } catch (err) {
            console.error(`[SHUTDOWN] ${err && err.message ? err.message : err}`);
        } finally {
            clearTimeout(timer);
            if (opts.exit !== false) process.exit(0);
        }
    };
}

function printMenu(compact, canOpenBrowser, hasWeb) {
    if (compact) {
        console.log("\nMenu:");
        console.log(" 1. Trạng thái   2. Mở trình duyệt");
        console.log(" 3. Reload       4. Đổi game");
        console.log(" 5. Resume hết   6. Check token");
        console.log(" 7. Thoát");
    } else {
        console.log("\n--- Menu điều khiển nhanh ---");
        console.log("  1. Xem trạng thái tài khoản");
        console.log(`  2. ${hasWeb ? (canOpenBrowser ? "Mở lại trình duyệt" : "Hiện link Web Panel") : "Web Panel đang tắt"}`);
        console.log("  3. Reload accounts.json");
        console.log("  4. Đổi game (roll tất cả)");
        console.log("  5. Resume tất cả tài khoản");
        console.log("  6. Check token tất cả");
        console.log("  7. Thoát an toàn");
    }
}

async function runCheckAll(manager) {
    const snap = getSafeSnapshot(manager);
    const accounts = Array.isArray(snap.accounts) ? snap.accounts : [];
    if (accounts.length === 0) {
        console.log("[CHECK] Chưa có tài khoản để kiểm tra.");
        return;
    }
    if (typeof manager.checkAccount !== "function") {
        console.log("[CHECK] Manager chưa hỗ trợ checkAccount().");
        return;
    }
    for (const acc of accounts) {
        const name = acc.name || acc.tag;
        if (!name) continue;
        try {
            const res = await manager.checkAccount(name);
            console.log(`[CHECK] ${res && res.message ? res.message : `${name}: ${res && res.ok ? "OK" : "LỖI"}`}`);
        } catch (err) {
            console.log(`[CHECK] ${name}: LỖI ${err.message}`);
        }
    }
}

function startCompactFallbackMenu(manager, url, opts = {}) {
    const compact = Boolean(opts.compact);
    const canOpenBrowser = opts.canOpenBrowser !== false;
    const platform = opts.platform || process.platform;
    const stdin = process.stdin;

    if (!stdin || !stdin.isTTY || stdin.destroyed || opts.disableMenu) {
        return { close() {} };
    }

    let rl;
    try {
        rl = readline.createInterface({ input: stdin, output: process.stdout });
    } catch (_) {
        return { close() {} };
    }

    rl.on("error", () => {});
    printMenu(compact, canOpenBrowser, Boolean(url));

    let busy = false;
    rl.on("line", async (raw) => {
        const cmd = String(raw || "").trim().toLowerCase();
        if (!cmd || busy) return;
        busy = true;
        try {
            if (cmd === "1" || cmd === "status" || cmd === "list") {
                const lines = formatStatusLines(getSafeSnapshot(manager), { compact });
                console.log(lines.join("\n"));
            } else if (cmd === "2" || cmd === "open") {
                if (!url) {
                    console.log("[WEB] Web Panel đang tắt ở chế độ --no-web.");
                } else if (canOpenBrowser && openBrowser(url, platform)) {
                    console.log(`[WEB] Đã gửi lệnh mở trình duyệt: ${url}`);
                } else {
                    console.log(`[WEB] Mở liên kết này: ${url}`);
                }
            } else if (cmd === "3" || cmd === "reload") {
                if (typeof manager.syncFromFile === "function") {
                    await manager.syncFromFile("cli-reload");
                    console.log("[SYS] Đã reload accounts.json.");
                }
            } else if (cmd === "4" || cmd === "roll") {
                if (typeof manager.rollGames === "function") {
                    await manager.rollGames();
                    console.log("[SYS] Đã đổi game ngẫu nhiên cho các tài khoản đang online.");
                }
            } else if (cmd === "5" || cmd === "resume") {
                if (typeof manager.resumeAccount === "function") {
                    await manager.resumeAccount();
                    console.log("[SYS] Đã resume tất cả tài khoản đang tạm ngắt.");
                }
            } else if (cmd === "6" || cmd === "check") {
                await runCheckAll(manager);
            } else if (cmd === "7" || cmd === "exit" || cmd === "quit" || cmd === "q") {
                if (typeof opts.onExit === "function") {
                    await opts.onExit("menu-exit");
                }
                return;
            } else if (cmd === "menu" || cmd === "help" || cmd === "?") {
                printMenu(compact, canOpenBrowser, Boolean(url));
            } else {
                console.log("Nhập số 1-7 (hoặc 'help' để xem lại menu).");
            }
        } catch (err) {
            console.log(`[ERR] ${err && err.message ? err.message : err}`);
        } finally {
            busy = false;
        }
    });

    return {
        close() {
            try { rl.close(); } catch (_) {}
        },
    };
}

function startClassicConsole(manager, opts = {}) {
    const stdin = process.stdin;
    if (!stdin || stdin.destroyed || stdin.readableEnded) {
        return { close() {} };
    }

    let rl;
    try {
        rl = readline.createInterface({ input: stdin, terminal: false });
    } catch (_) {
        return { close() {} };
    }

    rl.on("error", () => {});
    stdin.on("error", () => {});

    rl.on("line", async (line) => {
        const raw = String(line || "").trim();
        if (!raw) return;
        const parts = raw.split(/\s+/);
        const cmd = parts[0].toLowerCase();

        try {
            if (cmd === "status" || cmd === "list") {
                console.log(formatStatusLines(getSafeSnapshot(manager)).join("\n"));
                return;
            }

            if (cmd === "add" || cmd === "settoken") {
                if (!parts[1] || !parts[2]) {
                    console.log("Usage: add <Name> <Token> [GuildID] [ChannelID]");
                    return;
                }
                const r = await manager.upsertAccountData({
                    name: parts[1],
                    token: parts[2],
                    guildId: parts[3],
                    channelId: parts[4],
                });
                console.log(r && r.ok ? `OK ${r.name || parts[1]}${r.tokenMask ? ` [${r.tokenMask}]` : ""}` : `ERR ${r && r.error ? r.error : "upsert failed"}`);
                return;
            }

            if (cmd === "del" || cmd === "remove") {
                if (!parts[1]) return console.log("Usage: del <Name>");
                const r = await manager.deleteAccountByName(parts[1]);
                console.log(r && r.ok ? `Deleted ${parts[1]}` : `ERR ${r && r.error ? r.error : "delete failed"}`);
                return;
            }

            if (cmd === "pause") {
                if (!parts[1]) return console.log("Usage: pause <Name> [Minutes]");
                const r = await manager.pauseAccount(parts[1], Number(parts[2]) || 0);
                console.log(r && r.message ? r.message : (r && r.ok ? `Paused ${parts[1]}` : `ERR ${r && r.error ? r.error : "not found"}`));
                return;
            }

            if (cmd === "resume") {
                const r = await manager.resumeAccount(parts[1] || "");
                console.log(r && r.message ? r.message : "Resumed.");
                return;
            }

            if (cmd === "watch") {
                if (!parts[1]) return console.log("Usage: watch <UserID|off>");
                const enabled = parts[1].toLowerCase() !== "off";
                const r = await manager.updateWatch({ enabled, userId: enabled ? parts[1] : "" });
                console.log(r && r.message ? r.message : (enabled ? "Watch ON" : "Watch OFF"));
                return;
            }

            if (cmd === "deadchat") {
                const arg = (parts[1] || "").toLowerCase();
                if (arg === "test") {
                    const r = await manager.triggerDeadChatBroadcast(true);
                    console.log(r && r.ok ? `DeadChat test: ${r.sentOk}/${r.total}` : `ERR ${r && r.error ? r.error : "failed"}`);
                    return;
                }
                if (arg !== "on" && arg !== "off") {
                    console.log("Usage: deadchat on [ChannelID] | deadchat off | deadchat test");
                    return;
                }
                const payload = { enabled: arg === "on" };
                if (arg === "on" && parts[2]) payload.channelId = parts[2];
                const r = await manager.updateDeadChat(payload);
                console.log(r && r.message ? r.message : (payload.enabled ? "DeadChat ON" : "DeadChat OFF"));
                return;
            }

            if (cmd === "check") {
                if (parts[1]) {
                    const r = await manager.checkAccount(parts[1]);
                    console.log(r && r.message ? r.message : `${parts[1]}: ${r && r.ok ? "OK" : "ERR"}`);
                } else {
                    await runCheckAll(manager);
                }
                return;
            }

            if (cmd === "roll") {
                const r = await manager.rollGames(parts[1] || "");
                console.log(r && r.message ? r.message : "Rolled games.");
                return;
            }

            if (cmd === "rejoin") {
                const r = await manager.rejoinAccount(parts[1] || "");
                console.log(r && r.message ? r.message : "Rejoin sent.");
                return;
            }

            if (cmd === "reload") {
                await manager.syncFromFile("console-reload");
                console.log("Reloaded accounts.json.");
                return;
            }

            if (cmd === "start") {
                const r = await manager.startAccount(parts[1] || "");
                console.log(r && r.message ? r.message : "Started.");
                return;
            }

            if (cmd === "stop") {
                const r = await manager.stopAccount(parts[1] || "");
                console.log(r && r.message ? r.message : "Stopped.");
                return;
            }

            if (cmd === "exit" || cmd === "quit") {
                if (typeof opts.onExit === "function") await opts.onExit("console-exit");
                return;
            }

            console.log("Commands: status | add | del | pause | resume | watch | deadchat | check | roll | rejoin | reload | start | stop | exit");
        } catch (err) {
            console.log(`ERR ${err && err.message ? err.message : err}`);
        }
    });

    return {
        close() {
            try { rl.close(); } catch (_) {}
        },
    };
}

function getSuggestedUserName() {
    try {
        return os.userInfo().username || "user";
    } catch (_) {
        return "user";
    }
}

module.exports = {
    DEFAULT_PORT,
    parseCliArgs,
    normalizePort,
    isLocalHost,
    isPublicHost,
    loadConfigSafe,
    getBrowserUrl,
    openBrowser,
    acquireTermuxWakeLock,
    releaseTermuxWakeLock,
    rotateLogFileIfNeeded,
    appendLogLine,
    isManagedDaemonEnv,
    isDesktopDisplayAvailable,
    printStartupBanner,
    formatStatusLines,
    getSafeSnapshot,
    createShutdownHandler,
    startCompactFallbackMenu,
    startClassicConsole,
    getSuggestedUserName,
};
