"use strict";

const http = require("http");
const https = require("https");
const {
    SUPER_PROPS_OBJ,
    SUPER_PROPERTIES,
    MAX_RESPONSE_BYTES,
    API_TIMEOUT_MS,
} = require("./constants");
const { createProxyAgent, validateProxyUrl } = require("./proxy");

function parseRetryAfter(headers, data) {
    if (data && typeof data.retry_after === "number" && Number.isFinite(data.retry_after) && data.retry_after >= 0) {
        return {
            retryAfterSec: data.retry_after,
            retryAfterMs: Math.max(0, Math.ceil(data.retry_after * 1000)),
        };
    }

    const raw = headers && (headers["retry-after"] || headers["Retry-After"]);
    if (raw === undefined || raw === null || raw === "") {
        return { retryAfterSec: 0, retryAfterMs: 0 };
    }

    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0) {
        return {
            retryAfterSec: num,
            retryAfterMs: Math.max(0, Math.ceil(num * 1000)),
        };
    }

    const parsedDate = Date.parse(String(raw));
    if (!Number.isNaN(parsedDate)) {
        const ms = Math.max(0, parsedDate - Date.now());
        return {
            retryAfterSec: Math.ceil(ms / 1000),
            retryAfterMs: ms,
        };
    }

    return { retryAfterSec: 0, retryAfterMs: 0 };
}

function discordApi(method, apiPath, token, body = null, useSuperProps = true, options = {}) {
    return new Promise(resolve => {
        const timeoutMs = Number(options.timeout) || API_TIMEOUT_MS;
        const maxBytes = Number(options.maxBytes) || MAX_RESPONSE_BYTES;
        const baseUrl = options.baseUrl || "https://discord.com";

        let targetUrl;
        try {
            const fullPath = apiPath.startsWith("http://") || apiPath.startsWith("https://")
                ? apiPath
                : (apiPath.startsWith("/api/") ? `${baseUrl}${apiPath}` : `${baseUrl}/api/v9${apiPath}`);
            targetUrl = new URL(fullPath);
        } catch (err) {
            resolve({ ok: false, status: 0, data: null, error: `URL không hợp lệ: ${err.message}`, retryAfterMs: 0, retryAfterSec: 0 });
            return;
        }

        const isHttps = targetUrl.protocol === "https:";
        const lib = isHttps ? https : http;

        let agent = options.agent || undefined;
        let ownsAgent = false;
        if (!agent && options.proxy) {
            const check = validateProxyUrl(options.proxy);
            if (!check.ok) {
                resolve({
                    ok: false,
                    status: 0,
                    data: null,
                    error: `Proxy không hợp lệ: ${check.error}`,
                    retryAfterMs: 0,
                    retryAfterSec: 0,
                });
                return;
            }
            if (!check.empty) {
                try {
                    agent = createProxyAgent(check.normalized, {
                        protocol: targetUrl.protocol,
                        timeout: timeoutMs,
                        rejectUnauthorized: options.rejectUnauthorized,
                    });
                    ownsAgent = true;
                } catch (err) {
                    resolve({
                        ok: false,
                        status: 0,
                        data: null,
                        error: `Lỗi khởi tạo proxy agent: ${err.message}`,
                        retryAfterMs: 0,
                        retryAfterSec: 0,
                    });
                    return;
                }
            }
        }

        const payload = body !== null && body !== undefined ? JSON.stringify(body) : null;
        const headers = {
            "User-Agent": SUPER_PROPS_OBJ.browser_user_agent,
            "Accept": "*/*",
            "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
            "X-Discord-Locale": "vi",
            "Origin": "https://discord.com",
            "Referer": "https://discord.com/channels/@me",
        };
        if (token) headers.Authorization = token;
        if (useSuperProps) headers["X-Super-Properties"] = SUPER_PROPERTIES;
        if (payload !== null) {
            headers["Content-Type"] = "application/json";
            headers["Content-Length"] = Buffer.byteLength(payload);
        } else if (method === "PUT" || method === "POST" || method === "PATCH") {
            headers["Content-Length"] = 0;
        }

        let settled = false;
        const finish = result => {
            if (settled) return;
            settled = true;
            if (ownsAgent && agent) {
                try { agent.destroy(); } catch (_) { }
            }
            resolve(result);
        };

        const req = lib.request(
            {
                hostname: targetUrl.hostname.replace(/^\[|\]$/g, ""),
                port: targetUrl.port ? Number(targetUrl.port) : (isHttps ? 443 : 80),
                path: `${targetUrl.pathname}${targetUrl.search}`,
                method,
                timeout: timeoutMs,
                agent,
                headers,
            },
            res => {
                const chunks = [];
                let totalBytes = 0;
                let aborted = false;

                res.on("data", chunk => {
                    if (aborted) return;
                    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                    totalBytes += buf.length;
                    if (totalBytes > maxBytes) {
                        aborted = true;
                        res.destroy();
                        finish({
                            ok: false,
                            status: res.statusCode || 0,
                            data: null,
                            headers: res.headers,
                            error: "response_too_large",
                            retryAfterMs: 0,
                            retryAfterSec: 0,
                        });
                        return;
                    }
                    chunks.push(buf);
                });

                res.on("end", () => {
                    if (aborted) return;
                    const raw = chunks.length > 0 ? Buffer.concat(chunks).toString("utf8") : "";
                    let data = null;
                    if (raw) {
                        try { data = JSON.parse(raw); } catch (_) { }
                    }
                    const status = res.statusCode || 0;
                    const { retryAfterMs, retryAfterSec } = parseRetryAfter(res.headers, data);
                    finish({
                        ok: status >= 200 && status < 300,
                        status,
                        data,
                        headers: res.headers,
                        retryAfterMs,
                        retryAfterSec,
                        error: status >= 200 && status < 300 ? null : (data && data.message ? String(data.message) : null),
                    });
                });

                res.on("error", err => {
                    if (aborted) return;
                    finish({
                        ok: false,
                        status: res.statusCode || 0,
                        data: null,
                        headers: res.headers,
                        error: err.message,
                        retryAfterMs: 0,
                        retryAfterSec: 0,
                    });
                });
            }
        );

        req.on("timeout", () => {
            req.destroy();
            finish({ ok: false, status: 0, data: null, error: "timeout", retryAfterMs: 0, retryAfterSec: 0 });
        });

        req.on("error", err => {
            finish({ ok: false, status: 0, data: null, error: err.message, retryAfterMs: 0, retryAfterSec: 0 });
        });

        if (payload !== null) req.write(payload);
        req.end();
    });
}

module.exports = {
    discordApi,
    parseRetryAfter,
};
