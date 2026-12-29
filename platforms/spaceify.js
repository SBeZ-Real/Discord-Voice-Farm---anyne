"use strict";

const path = require("path");
const { FarmManager } = require("../core/manager");
const helper = require("./launch-helper");

const ROOT_DIR = path.resolve(__dirname, "..");

async function main() {
    const cfg = helper.loadConfigSafe(ROOT_DIR) || {};
    const webCfg = cfg.web || {};
    const host = String(process.env.WEB_HOST || "0.0.0.0").trim() || "0.0.0.0";
    const envPort = helper.normalizePort(process.env.SERVER_PORT || process.env.PORT, 0);
    const port = envPort || helper.normalizePort(webCfg.port || helper.DEFAULT_PORT, helper.DEFAULT_PORT);

    const manager = new FarmManager({
        platform: "spaceify",
        host,
        port: envPort || undefined,
        defaultHost: host,
        defaultPort: port,
        plainLogs: true,
        enableWeb: true,
    });

    let consoleHandle = { close() {} };
    const shutdown = helper.createShutdownHandler(async () => {
        consoleHandle.close();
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
    const url = typeof manager.getWebUrl === "function"
        ? manager.getWebUrl()
        : `http://${boundHost}:${boundPort}`;

    helper.printStartupBanner({
        plain: true,
        platform: "spaceify",
        version: snap.version || "2.1.0",
        host: boundHost,
        port: boundPort,
        url,
        accountsCount: Array.isArray(snap.accounts) ? snap.accounts.length : 0,
        catalogCount: snap.catalogCount || 0,
        setupRequired: Boolean(webInfo.setupRequired || manager.setupRequired),
        setupCode: manager.setupCode || webInfo.setupCode || "",
        note: "Console ready (type 'status' or 'help').",
    });

    consoleHandle = helper.startClassicConsole(manager, { onExit: shutdown });
}

main().catch((err) => {
    console.error(`[FATAL] ${err && err.stack ? err.stack : err}`);
    process.exit(1);
});
