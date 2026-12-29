"use strict";

const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const http = require("node:http");

const {
    parseProxyUrl,
    validateProxyUrl,
    maskProxyUrl,
    createProxyAgent,
    createTunnelSocket,
    testProxyReachability,
} = require("../core/proxy");

const serversToClose = [];

function listenServer(server) {
    serversToClose.push(server);
    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            server.removeListener("error", reject);
            const addr = server.address();
            resolve({ host: "127.0.0.1", port: addr.port });
        });
    });
}

function closeServer(server) {
    return new Promise((resolve) => {
        if (!server.listening) return resolve();
        if (typeof server.closeAllConnections === "function") server.closeAllConnections();
        server.close(() => resolve());
    });
}

afterEach(async () => {
    while (serversToClose.length > 0) {
        await closeServer(serversToClose.pop());
    }
});

function createEchoServer() {
    let hitCount = 0;
    const server = http.createServer((req, res) => {
        hitCount++;
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({
                ok: true,
                method: req.method,
                url: req.url,
                headers: req.headers,
                body: Buffer.concat(chunks).toString("utf8"),
                hitCount,
            }));
        });
    });
    return { server, getHitCount: () => hitCount };
}

function createHttpConnectProxy({ expectedAuth = null } = {}) {
    let connectCount = 0;
    const server = net.createServer((clientSocket) => {
        let buf = Buffer.alloc(0);
        const onData = (chunk) => {
            buf = Buffer.concat([buf, chunk]);
            const endIdx = buf.indexOf("\r\n\r\n");
            if (endIdx === -1) return;
            clientSocket.removeListener("data", onData);

            const head = buf.subarray(0, endIdx).toString("latin1");
            const leftover = buf.subarray(endIdx + 4);
            const lines = head.split("\r\n");
            const m = lines[0].match(/^CONNECT\s+([^:\s]+):(\d+)\s+HTTP\/1\.[01]$/i);
            if (!m) {
                clientSocket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
                return;
            }

            if (expectedAuth) {
                const authLine = lines.find((l) => l.toLowerCase().startsWith("proxy-authorization:"));
                const expectedVal = "Basic " + Buffer.from(`${expectedAuth.user}:${expectedAuth.pass}`).toString("base64");
                if (!authLine || authLine.slice(authLine.indexOf(":") + 1).trim() !== expectedVal) {
                    clientSocket.end("HTTP/1.1 407 Proxy Authentication Required\r\n\r\n");
                    return;
                }
            }

            connectCount++;
            const targetHost = m[1];
            const targetPort = Number(m[2]);
            const upstream = net.connect({ host: targetHost, port: targetPort }, () => {
                clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
                if (leftover.length > 0) upstream.write(leftover);
                clientSocket.pipe(upstream);
                upstream.pipe(clientSocket);
            });
            upstream.on("error", () => {
                clientSocket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
            });
            clientSocket.on("error", () => upstream.destroy());
        };
        clientSocket.on("data", onData);
        clientSocket.on("error", () => {});
    });
    return { server, getConnectCount: () => connectCount };
}

function createSocks5Proxy({ expectedAuth = null } = {}) {
    let connectCount = 0;
    const server = net.createServer((socket) => {
        let stage = "greeting";
        let buf = Buffer.alloc(0);
        let upstream = null;

        const processBuf = () => {
            if (stage === "greeting") {
                if (buf.length < 2) return;
                const nMethods = buf[1];
                if (buf.length < 2 + nMethods) return;
                const methods = [...buf.subarray(2, 2 + nMethods)];
                buf = buf.subarray(2 + nMethods);

                if (expectedAuth) {
                    if (!methods.includes(0x02)) {
                        socket.end(Buffer.from([0x05, 0xff]));
                        return;
                    }
                    stage = "auth";
                    socket.write(Buffer.from([0x05, 0x02]));
                } else {
                    if (!methods.includes(0x00)) {
                        socket.end(Buffer.from([0x05, 0xff]));
                        return;
                    }
                    stage = "request";
                    socket.write(Buffer.from([0x05, 0x00]));
                }
                if (buf.length > 0) processBuf();
                return;
            }

            if (stage === "auth") {
                if (buf.length < 2) return;
                const uLen = buf[1];
                if (buf.length < 2 + uLen + 1) return;
                const pLen = buf[2 + uLen];
                if (buf.length < 2 + uLen + 1 + pLen) return;
                const user = buf.subarray(2, 2 + uLen).toString("utf8");
                const pass = buf.subarray(3 + uLen, 3 + uLen + pLen).toString("utf8");
                buf = buf.subarray(3 + uLen + pLen);

                if (user === expectedAuth.user && pass === expectedAuth.pass) {
                    stage = "request";
                    socket.write(Buffer.from([0x01, 0x00]));
                    if (buf.length > 0) processBuf();
                } else {
                    socket.end(Buffer.from([0x01, 0x01]));
                }
                return;
            }

            if (stage === "request") {
                if (buf.length < 4) return;
                const cmd = buf[1];
                const atyp = buf[3];
                let host = "";
                let offset = 4;

                if (atyp === 0x01) {
                    if (buf.length < 10) return;
                    host = `${buf[4]}.${buf[5]}.${buf[6]}.${buf[7]}`;
                    offset = 8;
                } else if (atyp === 0x03) {
                    if (buf.length < 5) return;
                    const len = buf[4];
                    if (buf.length < 5 + len + 2) return;
                    host = buf.subarray(5, 5 + len).toString("utf8");
                    offset = 5 + len;
                } else if (atyp === 0x04) {
                    if (buf.length < 22) return;
                    const parts = [];
                    for (let i = 0; i < 8; i++) parts.push(buf.readUInt16BE(4 + i * 2).toString(16));
                    host = parts.join(":");
                    offset = 20;
                } else {
                    socket.end(Buffer.from([0x05, 0x08, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
                    return;
                }

                const port = buf.readUInt16BE(offset);
                const leftover = buf.subarray(offset + 2);
                if (cmd !== 0x01) {
                    socket.end(Buffer.from([0x05, 0x07, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
                    return;
                }

                stage = "tunnel";
                socket.removeListener("data", onData);
                connectCount++;

                upstream = net.connect({ host, port }, () => {
                    socket.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 0]));
                    if (leftover.length > 0) upstream.write(leftover);
                    socket.pipe(upstream);
                    upstream.pipe(socket);
                });
                upstream.on("error", () => {
                    socket.end(Buffer.from([0x05, 0x05, 0x00, 0x01, 0, 0, 0, 0, 0, 0]));
                });
            }
        };

        const onData = (chunk) => {
            buf = Buffer.concat([buf, chunk]);
            processBuf();
        };
        socket.on("data", onData);
        socket.on("error", () => { if (upstream) upstream.destroy(); });
    });
    return { server, getConnectCount: () => connectCount };
}

function httpGetThroughProxy(targetUrl, proxyUrl) {
    const u = new URL(targetUrl);
    const agent = createProxyAgent(proxyUrl, { protocol: u.protocol, timeout: 5000 });
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: u.hostname,
            port: Number(u.port),
            path: u.pathname + u.search,
            method: "GET",
            agent,
            headers: { "X-Tunnel-Check": "yes" },
        }, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                agent.destroy();
                resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
            });
        });
        req.on("error", (err) => { agent.destroy(); reject(err); });
        req.end();
    });
}

describe("core/proxy.js", () => {
    it("parses, validates, and masks valid and invalid proxy URLs", () => {
        assert.equal(parseProxyUrl(""), null);
        assert.equal(validateProxyUrl("").empty, true);
        assert.equal(validateProxyUrl("http://user:pass@127.0.0.1:8080").ok, true);
        assert.equal(maskProxyUrl("http://alice:s3cr3t@127.0.0.1:8080"), "http://***@127.0.0.1:8080");
        assert.equal(maskProxyUrl("socks5://bob:pw@proxy.local:1080"), "socks5://***@proxy.local:1080");
        assert.equal(maskProxyUrl("http://127.0.0.1:8080"), "http://127.0.0.1:8080");

        assert.equal(validateProxyUrl("ftp://127.0.0.1:21").ok, false);
        assert.equal(validateProxyUrl("http://127.0.0.1:99999").ok, false);
        assert.equal(validateProxyUrl("not-a-proxy").ok, false);
        assert.equal(validateProxyUrl("http://bad host:8080").ok, false);
        assert.throws(() => parseProxyUrl("ftp://127.0.0.1:21"));
    });

    it("tunnels HTTP requests through a local HTTP CONNECT proxy (no auth & Basic auth)", async () => {
        const echo = createEchoServer();
        const echoAddr = await listenServer(echo.server);

        const proxyNoAuth = createHttpConnectProxy();
        const p1Addr = await listenServer(proxyNoAuth.server);

        const r1 = await httpGetThroughProxy(
            `http://127.0.0.1:${echoAddr.port}/ping?a=1`,
            `http://127.0.0.1:${p1Addr.port}`
        );
        assert.equal(r1.status, 200);
        assert.equal(r1.body.url, "/ping?a=1");
        assert.equal(r1.body.headers["x-tunnel-check"], "yes");
        assert.equal(proxyNoAuth.getConnectCount(), 1);
        assert.equal(echo.getHitCount(), 1);

        const proxyAuth = createHttpConnectProxy({ expectedAuth: { user: "alice", pass: "s3cr3t" } });
        const p2Addr = await listenServer(proxyAuth.server);

        const r2 = await httpGetThroughProxy(
            `http://127.0.0.1:${echoAddr.port}/authed`,
            `http://alice:s3cr3t@127.0.0.1:${p2Addr.port}`
        );
        assert.equal(r2.status, 200);
        assert.equal(r2.body.url, "/authed");
        assert.equal(proxyAuth.getConnectCount(), 1);

        await assert.rejects(
            () => createTunnelSocket(`http://alice:wrong@127.0.0.1:${p2Addr.port}`, "127.0.0.1", echoAddr.port, { timeout: 3000 }),
            /407/
        );
    });

    it("tunnels HTTP requests through a local SOCKS5 proxy (no auth & user/pass auth)", async () => {
        const echo = createEchoServer();
        const echoAddr = await listenServer(echo.server);

        const socksNoAuth = createSocks5Proxy();
        const s1Addr = await listenServer(socksNoAuth.server);

        const r1 = await httpGetThroughProxy(
            `http://127.0.0.1:${echoAddr.port}/socks-noauth`,
            `socks5://127.0.0.1:${s1Addr.port}`
        );
        assert.equal(r1.status, 200);
        assert.equal(r1.body.url, "/socks-noauth");
        assert.equal(socksNoAuth.getConnectCount(), 1);

        const socksAuth = createSocks5Proxy({ expectedAuth: { user: "bob", pass: "p@ss" } });
        const s2Addr = await listenServer(socksAuth.server);

        const r2 = await httpGetThroughProxy(
            `http://127.0.0.1:${echoAddr.port}/socks-auth`,
            `socks5://bob:p%40ss@127.0.0.1:${s2Addr.port}`
        );
        assert.equal(r2.status, 200);
        assert.equal(r2.body.url, "/socks-auth");
        assert.equal(socksAuth.getConnectCount(), 1);

        await assert.rejects(
            () => createTunnelSocket(`socks5://bob:bad@127.0.0.1:${s2Addr.port}`, "127.0.0.1", echoAddr.port, { timeout: 3000 }),
            /SOCKS5/
        );

        // testProxyReachability end-to-end against local echo server via SOCKS5
        const reach = await testProxyReachability(`socks5://bob:p%40ss@127.0.0.1:${s2Addr.port}`, {
            targetUrl: `http://127.0.0.1:${echoAddr.port}/health`,
            timeout: 3000,
        });
        assert.equal(reach.ok, true);
        assert.equal(reach.status, 200);
        assert.equal(reach.masked, `socks5://***@127.0.0.1:${s2Addr.port}`);
        assert.equal(reach.masked.includes("p@ss"), false);

        // Invalid proxy URL rejected cleanly
        const bad = await testProxyReachability("ftp://127.0.0.1:21");
        assert.equal(bad.ok, false);
        assert.match(bad.error, /không hỗ trợ/i);
    });
});
