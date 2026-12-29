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

    const wakeLockAcquired = helper.acquireTermuxWakeLock();

    const manager = new FarmManager({
        platform: "termux",
        host: envHost || undefined,
        port: envPort || undefined,
        defaultHost: "127.0.0.1",
        defaultPort: helper.DEFAULT_PORT,
        plainLogs: false,
        enableWeb,
        logFile: args.logFile || "",
    });

    let menuHandle = { close() {} };
    const shutdown = helper.createShutdownHandler(async () => {
        menuHandle.close();
        try {
            if (typeof manager.shutdown === "function") {
                await manager.shutdown();
            }
        } finally {
            if (wakeLockAcquired) {
                helper.releaseTermuxWakeLock();
            }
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

    let opened = false;
    if (enableWeb && !args.noOpen && openUrl) {
        opened = helper.openBrowser(openUrl, "termux");
    }

    helper.printStartupBanner({
        plain: false,
        compact: true,
        platform: "termux",
        version: snap.version || "2.1.0",
        host: boundHost,
        port: boundPort,
        url: openUrl,
        accountsCount: Array.isArray(snap.accounts) ? snap.accounts.length : 0,
        catalogCount: snap.catalogCount || 0,
        setupRequired: Boolean(webInfo.setupRequired || manager.setupRequired),
        setupCode: manager.setupCode || webInfo.setupCode || "",
        wakeLock: wakeLockAcquired,
        note: enableWeb
            ? (opened ? "Đã mở trình duyệt điện thoại." : `Chạm/mở: ${openUrl}`)
            : "Chế độ tiết kiệm RAM (WEB_DISABLED=1).",
    });

    menuHandle = helper.startCompactFallbackMenu(manager, openUrl, {
        platform: "termux",
        compact: true,
        canOpenBrowser: true,
        onExit: shutdown,
    });
}

main().catch((err) => {
    helper.releaseTermuxWakeLock();
    console.error(`[FATAL] ${err && err.stack ? err.stack : err}`);
    process.exit(1);
});
