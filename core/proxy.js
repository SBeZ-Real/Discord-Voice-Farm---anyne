"use strict";

const net = require("net");
const tls = require("tls");
const http = require("http");
const https = require("https");

const SUPPORTED_PROTOCOLS = new Set(["http:", "https:", "socks5:", "socks5h:", "socks:"]);
const DEFAULT_PORTS = {
    "http:": 80,
    "https:": 443,
    "socks5:": 1080,
    "socks5h:": 1080,
    "socks:": 1080,
};
const MAX_CONNECT_HEADER_BYTES = 16 * 1024;

const SOCKS5_ERRORS = {
    0x01: "general SOCKS server failure",
    0x02: "connection not allowed by ruleset",
    0x03: "network unreachable",
    0x04: "host unreachable",
    0x05: "connection refused",
    0x06: "TTL expired",
    0x07: "command not supported",
    0x08: "address type not supported",
};

function stripBrackets(host) {
    const s = String(host || "");
    if (s.startsWith("[") && s.endsWith("]")) return s.slice(1, -1);
    return s;
}

function formatHostForHeader(host, port) {
    const clean = stripBrackets(host);
    const wrapped = net.isIPv6(clean) ? `[${clean}]` : clean;
    return `${wrapped}:${port}`;
}

function safeDecodeComponent(str) {
    try {
        return decodeURIComponent(str);
    } catch (_) {
        return null;
    }
}

function parseProxyUrl(raw) {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).trim();
    if (!str) return null;
    if (/[\r\n\0\s]/.test(str)) {
        throw new Error("Proxy URL chứa ký tự không hợp lệ.");
    }

    let u;
    try {
        u = new URL(str);
    } catch (_) {
        throw new Error("Proxy URL sai định dạng (cần http://, https:// hoặc socks5://).");
    }

    const protocol = u.protocol.toLowerCase();
    if (!SUPPORTED_PROTOCOLS.has(protocol)) {
        throw new Error(`Giao thức proxy không hỗ trợ: ${protocol} (chỉ hỗ trợ http, https, socks5).`);
    }

    const hostname = stripBrackets(u.hostname);
    if (!hostname) {
        throw new Error("Thiếu host trong proxy URL.");
    }

    let port;
    if (u.port) {
        if (!/^\d+$/.test(u.port)) throw new Error("Port proxy không hợp lệ.");
        port = Number(u.port);
    } else {
        port = DEFAULT_PORTS[protocol];
    }

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Port proxy phải nằm trong khoảng 1-65535 (nhận: ${u.port || port}).`);
    }

    const username = u.username ? safeDecodeComponent(u.username) : "";
    const password = u.password ? safeDecodeComponent(u.password) : "";
    if (username === null || password === null) {
        throw new Error("Thông tin đăng nhập proxy encode không hợp lệ.");
    }

    const isSocks = protocol === "socks5:" || protocol === "socks5h:" || protocol === "socks:";
    if (isSocks) {
        if (Buffer.byteLength(username, "utf8") > 255 || Buffer.byteLength(password, "utf8") > 255) {
            throw new Error("Username/password SOCKS5 quá dài (tối đa 255 bytes).");
        }
    }

    const hasAuth = Boolean(username || password);
    const scheme = protocol.slice(0, -1);
    const hostDisplay = net.isIPv6(hostname) ? `[${hostname}]` : hostname;
    const masked = hasAuth
        ? `${scheme}://***@${hostDisplay}:${port}`
        : `${scheme}://${hostDisplay}:${port}`;

    let normalized = `${scheme}://`;
    if (hasAuth) {
        normalized += `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`;
    }
    normalized += `${hostDisplay}:${port}`;

    return {
        raw: str,
        normalized,
        protocol,
        scheme,
        isSocks,
        isTlsProxy: protocol === "https:",
        host: hostname,
        hostname,
        port,
        username,
        password,
        hasAuth,
        masked,
    };
}

function validateProxyUrl(raw) {
    const str = String(raw ?? "").trim();
    if (!str) {
        return { ok: true, empty: true, normalized: "", masked: "", parsed: null };
    }
    try {
        const parsed = parseProxyUrl(str);
        return { ok: true, empty: false, normalized: parsed.normalized, masked: parsed.masked, parsed };
    } catch (err) {
        return { ok: false, empty: false, error: err.message, normalized: "", masked: "(invalid)", parsed: null };
    }
}

function maskProxyUrl(raw) {
    const str = String(raw ?? "").trim();
    if (!str) return "";
    try {
        return parseProxyUrl(str).masked;
    } catch (_) {
        return "(proxy không hợp lệ)";
    }
}

function ipv6ToBuffer(addr) {
    const clean = stripBrackets(addr).split("%")[0];
    const parts = clean.split("::");
    if (parts.length > 2) return null;

    const parseSide = side => {
        if (!side) return [];
        const items = side.split(":");
        const out = [];
        for (const item of items) {
            if (item.includes(".")) {
                const octs = item.split(".").map(Number);
                if (octs.length !== 4 || octs.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
                out.push((octs[0] << 8) | octs[1], (octs[2] << 8) | octs[3]);
            } else {
                const val = parseInt(item, 16);
                if (!/^[0-9a-fA-F]{1,4}$/.test(item) || Number.isNaN(val)) return null;
                out.push(val);
            }
        }
        return out;
    };

    const left = parseSide(parts[0]);
    if (left === null) return null;

    let full;
    if (parts.length === 2) {
        const right = parseSide(parts[1]);
        if (right === null) return null;
        const missing = 8 - left.length - right.length;
        if (missing < 0) return null;
        full = [...left, ...new Array(missing).fill(0), ...right];
    } else {
        if (left.length !== 8) return null;
        full = left;
    }

    const buf = Buffer.alloc(16);
    for (let i = 0; i < 8; i++) buf.writeUInt16BE(full[i], i * 2);
    return buf;
}

function buildSocks5Address(host) {
    const clean = stripBrackets(host);
    if (net.isIPv4(clean)) {
        const octs = clean.split(".").map(Number);
        return Buffer.from([0x01, octs[0], octs[1], octs[2], octs[3]]);
    }
    if (net.isIPv6(clean)) {
        const ip6 = ipv6ToBuffer(clean);
        if (ip6) return Buffer.concat([Buffer.from([0x04]), ip6]);
    }
    const hostBuf = Buffer.from(clean, "utf8");
    if (hostBuf.length === 0 || hostBuf.length > 255) {
        throw new Error("Target host quá dài cho SOCKS5.");
    }
    return Buffer.concat([Buffer.from([0x03, hostBuf.length]), hostBuf]);
}

function createBufferedReader(socket) {
    let buf = Buffer.alloc(0);
    let waiter = null;
    let closedErr = null;
    let detached = false;

    const flush = () => {
        if (!waiter) return;
        const { size, resolve, reject } = waiter;
        if (buf.length >= size) {
            const out = buf.subarray(0, size);
            buf = buf.subarray(size);
            waiter = null;
            resolve(out);
        } else if (closedErr) {
            waiter = null;
            reject(closedErr);
        }
    };

    const onData = chunk => {
        if (detached) return;
        buf = buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([buf, chunk]);
        flush();
    };
    const onEnd = () => {
        if (detached) return;
        closedErr = closedErr || new Error("Kết nối proxy bị đóng bất ngờ.");
        flush();
    };
    const onErr = err => {
        if (detached) return;
        closedErr = err;
        flush();
    };

    socket.on("data", onData);
    socket.on("end", onEnd);
    socket.on("close", onEnd);
    socket.on("error", onErr);

    return {
        readExact(size) {
            if (buf.length >= size) {
                const out = buf.subarray(0, size);
                buf = buf.subarray(size);
                return Promise.resolve(out);
            }
            if (closedErr) return Promise.reject(closedErr);
            return new Promise((resolve, reject) => {
                waiter = { size, resolve, reject };
            });
        },
        detach() {
            if (detached) return;
            detached = true;
            socket.removeListener("data", onData);
            socket.removeListener("end", onEnd);
            socket.removeListener("close", onEnd);
            socket.removeListener("error", onErr);
            if (buf.length > 0) {
                const leftover = buf;
                buf = Buffer.alloc(0);
                socket.unshift(leftover);
            }
        },
        fail(err) {
            closedErr = err;
            flush();
        },
    };
}

function connectToProxySocket(parsed, timeoutMs) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const done = (err, sock) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (err) {
                if (sock) sock.destroy();
                reject(err);
            } else {
                resolve(sock);
            }
        };

        let sock = null;
        const timer = setTimeout(() => {
            done(new Error(`Timeout kết nối tới proxy ${parsed.masked}`), sock);
        }, timeoutMs);

        sock = parsed.isTlsProxy
            ? tls.connect({ host: parsed.host, port: parsed.port, servername: parsed.host })
            : net.connect({ host: parsed.host, port: parsed.port });

        const eventName = parsed.isTlsProxy ? "secureConnect" : "connect";
        sock.once(eventName, () => done(null, sock));
        sock.once("error", err => done(new Error(`Lỗi kết nối proxy (${parsed.masked}): ${err.message}`), sock));
    });
}

async function performHttpConnect(socket, parsed, targetHost, targetPort) {
    const targetAuthority = formatHostForHeader(targetHost, targetPort);
    const lines = [
        `CONNECT ${targetAuthority} HTTP/1.1`,
        `Host: ${targetAuthority}`,
        "Proxy-Connection: Keep-Alive",
    ];
    if (parsed.hasAuth) {
        const creds = Buffer.from(`${parsed.username}:${parsed.password}`, "utf8").toString("base64");
        lines.push(`Proxy-Authorization: Basic ${creds}`);
    }
    lines.push("", "");

    await new Promise((resolve, reject) => {
        let buf = Buffer.alloc(0);
        let finished = false;

        const cleanup = () => {
            socket.removeListener("data", onData);
            socket.removeListener("end", onEnd);
            socket.removeListener("close", onEnd);
            socket.removeListener("error", onErr);
        };

        const finish = (err, leftover) => {
            if (finished) return;
            finished = true;
            cleanup();
            if (err) return reject(err);
            if (leftover && leftover.length > 0) socket.unshift(leftover);
            resolve();
        };

        const onData = chunk => {
            buf = buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([buf, chunk]);
            const headerEnd = buf.indexOf("\r\n\r\n");
            if (headerEnd === -1) {
                if (buf.length > MAX_CONNECT_HEADER_BYTES) {
                    finish(new Error("Phản hồi HTTP CONNECT từ proxy quá lớn."));
                }
                return;
            }
            const headerText = buf.subarray(0, headerEnd).toString("latin1");
            const leftover = buf.subarray(headerEnd + 4);
            const statusLine = headerText.split("\r\n")[0] || "";
            const m = statusLine.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
            if (!m) {
                finish(new Error(`Phản hồi HTTP CONNECT không hợp lệ: ${statusLine.slice(0, 80)}`));
                return;
            }
            const status = Number(m[1]);
            if (status === 407) {
                finish(new Error("Proxy yêu cầu xác thực hoặc sai user/pass (HTTP 407)."));
                return;
            }
            if (status < 200 || status >= 300) {
                finish(new Error(`Proxy từ chối CONNECT (HTTP ${status}).`));
                return;
            }
            finish(null, leftover);
        };

        const onEnd = () => finish(new Error("Proxy đóng kết nối trước khi hoàn tất CONNECT."));
        const onErr = err => finish(new Error(`Lỗi HTTP CONNECT proxy: ${err.message}`));

        socket.on("data", onData);
        socket.on("end", onEnd);
        socket.on("close", onEnd);
        socket.on("error", onErr);
        socket.write(lines.join("\r\n"));
    });
}

async function performSocks5Handshake(socket, parsed, targetHost, targetPort) {
    const reader = createBufferedReader(socket);
    try {
        const methods = parsed.hasAuth ? [0x00, 0x02] : [0x00];
        socket.write(Buffer.from([0x05, methods.length, ...methods]));

        const greeting = await reader.readExact(2);
        if (greeting[0] !== 0x05) {
            throw new Error(`Proxy không phản hồi đúng chuẩn SOCKS5 (ver=${greeting[0]}).`);
        }
        const selectedMethod = greeting[1];
        if (selectedMethod === 0xff) {
            throw new Error("SOCKS5 proxy không chấp nhận phương thức xác thực.");
        }
        if (selectedMethod === 0x02) {
            if (!parsed.hasAuth) {
                throw new Error("SOCKS5 proxy yêu cầu username/password.");
            }
            const uBuf = Buffer.from(parsed.username, "utf8");
            const pBuf = Buffer.from(parsed.password, "utf8");
            const authPacket = Buffer.concat([
                Buffer.from([0x01, uBuf.length]),
                uBuf,
                Buffer.from([pBuf.length]),
                pBuf,
            ]);
            socket.write(authPacket);
            const authResp = await reader.readExact(2);
            if (authResp[0] !== 0x01 || authResp[1] !== 0x00) {
                throw new Error("Xác thực SOCKS5 thất bại (sai username/password).");
            }
        } else if (selectedMethod !== 0x00) {
            throw new Error(`Phương thức xác thực SOCKS5 không hỗ trợ: ${selectedMethod}.`);
        }

        const addrBuf = buildSocks5Address(targetHost);
        const portBuf = Buffer.alloc(2);
        portBuf.writeUInt16BE(targetPort, 0);
        socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00]), addrBuf, portBuf]));

        const replyHead = await reader.readExact(4);
        if (replyHead[0] !== 0x05) {
            throw new Error(`Phản hồi CONNECT SOCKS5 không hợp lệ (ver=${replyHead[0]}).`);
        }
        if (replyHead[1] !== 0x00) {
            const reason = SOCKS5_ERRORS[replyHead[1]] || `code ${replyHead[1]}`;
            throw new Error(`SOCKS5 CONNECT thất bại: ${reason}.`);
        }

        const atyp = replyHead[3];
        if (atyp === 0x01) {
            await reader.readExact(6);
        } else if (atyp === 0x04) {
            await reader.readExact(18);
        } else if (atyp === 0x03) {
            const lenBuf = await reader.readExact(1);
            await reader.readExact(lenBuf[0] + 2);
        } else {
            throw new Error(`SOCKS5 trả về loại địa chỉ không hỗ trợ: ${atyp}.`);
        }
    } finally {
        reader.detach();
    }
}

async function createTunnelSocket(proxyUrl, targetHost, targetPort, options = {}) {
    const parsed = parseProxyUrl(proxyUrl);
    if (!parsed) throw new Error("Proxy URL rỗng.");

    const host = stripBrackets(targetHost);
    const port = Number(targetPort);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`Target host/port không hợp lệ (${targetHost}:${targetPort}).`);
    }

    const timeoutMs = Number(options.timeout) || 15000;
    const rawSocket = await connectToProxySocket(parsed, timeoutMs);

    let handshakeTimer = null;
    try {
        await new Promise((resolve, reject) => {
            handshakeTimer = setTimeout(() => {
                reject(new Error(`Timeout handshake proxy ${parsed.masked}`));
            }, timeoutMs);
            const run = parsed.isSocks
                ? performSocks5Handshake(rawSocket, parsed, host, port)
                : performHttpConnect(rawSocket, parsed, host, port);
            run.then(resolve, reject);
        });
    } catch (err) {
        rawSocket.destroy();
        throw err;
    } finally {
        if (handshakeTimer) clearTimeout(handshakeTimer);
    }

    if (options.tls) {
        const servername = options.servername || (net.isIP(host) ? undefined : host);
        const rejectUnauthorized = options.rejectUnauthorized !== false;
        return new Promise((resolve, reject) => {
            const tlsSocket = tls.connect({
                socket: rawSocket,
                servername,
                rejectUnauthorized,
            });
            const timer = setTimeout(() => {
                tlsSocket.destroy();
                reject(new Error(`Timeout TLS qua proxy ${parsed.masked}`));
            }, timeoutMs);
            tlsSocket.once("secureConnect", () => {
                clearTimeout(timer);
                tlsSocket.setTimeout(0);
                resolve(tlsSocket);
            });
            tlsSocket.once("error", err => {
                clearTimeout(timer);
                tlsSocket.destroy();
                reject(new Error(`Lỗi TLS qua proxy (${parsed.masked}): ${err.message}`));
            });
        });
    }

    rawSocket.setTimeout(0);
    return rawSocket;
}

function extractTargetFromAgentOptions(options, defaultPort) {
    const rawHost = options.hostname || options.host || "";
    let host = stripBrackets(rawHost);
    let port = Number(options.port) || defaultPort;
    if (!options.hostname && host.includes(":") && !net.isIPv6(host)) {
        const idx = host.lastIndexOf(":");
        const maybePort = Number(host.slice(idx + 1));
        if (Number.isInteger(maybePort) && maybePort > 0 && maybePort <= 65535) {
            host = host.slice(0, idx);
            if (!options.port) port = maybePort;
        }
    }
    return { host, port };
}

class ProxyHttpsAgent extends https.Agent {
    constructor(proxyUrl, options = {}) {
        super({ keepAlive: false, ...options.agentOptions });
        this.proxyParsed = parseProxyUrl(proxyUrl);
        if (!this.proxyParsed) throw new Error("Proxy URL rỗng.");
        this.proxyUrl = this.proxyParsed.normalized;
        this.timeoutMs = Number(options.timeout) || 15000;
        this.rejectUnauthorized = options.rejectUnauthorized !== false;
    }

    createConnection(options, callback) {
        const { host, port } = extractTargetFromAgentOptions(options, 443);
        const servername = options.servername || (net.isIP(host) ? undefined : host);
        const rejectUnauthorized = options.rejectUnauthorized !== undefined
            ? options.rejectUnauthorized
            : this.rejectUnauthorized;

        createTunnelSocket(this.proxyUrl, host, port, {
            timeout: this.timeoutMs,
            tls: true,
            servername,
            rejectUnauthorized,
        }).then(
            sock => callback(null, sock),
            err => callback(err)
        );
        return undefined;
    }
}

class ProxyHttpAgent extends http.Agent {
    constructor(proxyUrl, options = {}) {
        super({ keepAlive: false, ...options.agentOptions });
        this.proxyParsed = parseProxyUrl(proxyUrl);
        if (!this.proxyParsed) throw new Error("Proxy URL rỗng.");
        this.proxyUrl = this.proxyParsed.normalized;
        this.timeoutMs = Number(options.timeout) || 15000;
    }

    createConnection(options, callback) {
        const { host, port } = extractTargetFromAgentOptions(options, 80);
        createTunnelSocket(this.proxyUrl, host, port, {
            timeout: this.timeoutMs,
            tls: false,
        }).then(
            sock => callback(null, sock),
            err => callback(err)
        );
        return undefined;
    }
}

function createProxyAgent(proxyUrl, options = {}) {
    const protocol = String(options.protocol || (options.secure === false ? "http:" : "https:")).toLowerCase();
    if (protocol === "http:" || protocol === "ws:") {
        return new ProxyHttpAgent(proxyUrl, options);
    }
    return new ProxyHttpsAgent(proxyUrl, options);
}

function testProxyReachability(proxyUrl, options = {}) {
    const check = validateProxyUrl(proxyUrl);
    if (!check.ok) {
        return Promise.resolve({ ok: false, status: 0, latencyMs: 0, masked: "(invalid)", error: check.error });
    }
    if (check.empty) {
        return Promise.resolve({ ok: false, status: 0, latencyMs: 0, masked: "", error: "Chưa nhập proxy URL." });
    }

    const targetUrl = options.targetUrl || "https://discord.com/api/v9/experiments";
    let parsedTarget;
    try {
        parsedTarget = new URL(targetUrl);
    } catch (_) {
        return Promise.resolve({ ok: false, status: 0, latencyMs: 0, masked: check.masked, error: "targetUrl không hợp lệ." });
    }

    const isHttps = parsedTarget.protocol === "https:";
    const timeoutMs = Number(options.timeout) || 10000;
    const lib = isHttps ? https : http;
    const t0 = Date.now();

    let agent;
    try {
        agent = createProxyAgent(check.normalized, {
            protocol: parsedTarget.protocol,
            timeout: timeoutMs,
            rejectUnauthorized: options.rejectUnauthorized,
        });
    } catch (err) {
        return Promise.resolve({ ok: false, status: 0, latencyMs: Date.now() - t0, masked: check.masked, error: err.message });
    }

    return new Promise(resolve => {
        let settled = false;
        const done = result => {
            if (settled) return;
            settled = true;
            try { agent.destroy(); } catch (_) { }
            resolve(result);
        };

        const req = lib.request(
            {
                hostname: stripBrackets(parsedTarget.hostname),
                port: parsedTarget.port ? Number(parsedTarget.port) : (isHttps ? 443 : 80),
                path: `${parsedTarget.pathname}${parsedTarget.search}`,
                method: "GET",
                agent,
                timeout: timeoutMs,
                headers: {
                    "User-Agent": "DiscordVoiceFarm/2.1",
                    "Accept": "*/*",
                    "Connection": "close",
                },
            },
            res => {
                res.resume();
                const status = res.statusCode || 0;
                const latencyMs = Date.now() - t0;
                const ok = status >= 200 && status < 500;
                done({
                    ok,
                    status,
                    latencyMs,
                    masked: check.masked,
                    ...(ok ? {} : { error: `Upstream trả HTTP ${status}` }),
                });
            }
        );

        req.on("timeout", () => {
            req.destroy();
            done({ ok: false, status: 0, latencyMs: Date.now() - t0, masked: check.masked, error: "Timeout qua proxy." });
        });

        req.on("error", err => {
            done({ ok: false, status: 0, latencyMs: Date.now() - t0, masked: check.masked, error: err.message });
        });

        req.end();
    });
}

module.exports = {
    parseProxyUrl,
    validateProxyUrl,
    maskProxyUrl,
    createTunnelSocket,
    createProxyAgent,
    ProxyHttpAgent,
    ProxyHttpsAgent,
    testProxyReachability,
};
