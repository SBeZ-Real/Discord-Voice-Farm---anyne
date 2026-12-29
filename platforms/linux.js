"use strict";

const path = require("path");
const { FarmManager } = require("../core/manager");
const helper = require("./launch-helper");

const ROOT_DIR = path.resolve(__dirname, "..");

async function main() {
    const args = helper.parseCliArgs();
    const cfg = helper.loadConfigSafe(ROOT_DIR) || {};
    const webCfg = cfg.web || {};

    const envHost = String(args.host || process.env.WEB_HOST || "").trim();
    const envPort = helper.normalizePort(args.port || process.env.PORT, 0);
    const host = envHost || String(webCfg.host || "127.0.0.1").trim() || "127.0.0.1";
    const port = envPort || helper.normalizePort(webCfg.port || helper.DEFAULT_PORT, helper.DEFAULT_PORT);
    const enableWeb = !args.noWeb && process.env.WEB_DISABLED !== "1";
    const hasDisplay = helper.isDesktopDisplayAvailable();
    const daemonMode = args.headless || helper.isManagedDaemonEnv() || !process.stdin || !process.stdin.isTTY;
    const logFile = args.logFile ? path.resolve(args.logFile) : "";

    if (logFile) {
        helper.rotateLogFileIfNeeded(logFile);
    }

    const manager = new FarmManager({
        platform: "linux",
        host: envHost || undefined,
        port: envPort || undefined,
        defaultHost: "127.0.0.1",
        defaultPort: helper.DEFAULT_PORT,
        plainLogs: daemonMode,
        enableWeb,
        onLog: logFile
            ? (entry) => {
                const text = typeof entry === "string"
                    ? entry
                    : `[${entry.ts || new Date().toISOString()}] [${entry.tag || "SYS"}] ${entry.msg || ""}`;
                helper.appendLogLine(logFile, text);
            }
            : undefined,
    });

    let menuHandle = { close() {} };
    const shutdown = helper.createShutdownHandler(async () => {
        menuHandle.close();
        if (typeof manager.shutdown === "function") {
            await manager.shutdown();
        }
    });

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));

    await manager.start();

    const snap = helper.getSafeSnapshot(manager);
    const webInfo = snap.web || {};
    const boundHost = webInfo.host || manager.host || host;
    const boundPort = webInfo.port || manager.port || port;
    const openUrl = enableWeb ? helper.getBrowserUrl(boundHost, boundPort) : "";
    const canOpenDesktop = enableWeb && !args.headless && !args.noOpen && hasDisplay;
    const sshTunnel = enableWeb && !hasDisplay && helper.isLocalHost(boundHost)
        ? `ssh -L ${boundPort}:127.0.0.1:${boundPort} ${helper.getSuggestedUserName()}@<vps>`
        : "";

    let opened = false;
    if (canOpenDesktop && openUrl) {
        opened = helper.openBrowser(openUrl, "linux");
    }

    helper.printStartupBanner({
        plain: daemonMode,
        platform: "linux",
        version: snap.version || "2.1.0",
        host: boundHost,
        port: boundPort,
        url: openUrl,
        accountsCount: Array.isArray(snap.accounts) ? snap.accounts.length : 0,
        catalogCount: snap.catalogCount || 0,
        setupRequired: Boolean(webInfo.setupRequired || manager.setupRequired),
        setupCode: manager.setupCode || webInfo.setupCode || "",
        sshTunnel,
        logFile,
        note: enableWeb
            ? (opened
                ? "Đã mở trình duyệt desktop (xdg-open)."
                : (!hasDisplay ? "Chế độ VPS/headless (không mở trình duyệt)." : "Sẵn sàng."))
            : "Đang chạy chế độ không Web.",
    });

    if (!daemonMode) {
        menuHandle = helper.startCompactFallbackMenu(manager, openUrl, {
            platform: "linux",
            canOpenBrowser: hasDisplay,
            onExit: shutdown,
        });
    }
}

main().catch((err) => {
    console.error(`[FATAL] ${err && err.stack ? err.stack : err}`);
    process.exit(1);
});
