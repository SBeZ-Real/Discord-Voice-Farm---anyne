// ==UserScript==
// @name         Discord Mobile Lite & Voice Farm Manager
// @namespace    https://discord.com/
// @version      2.1.0
// @description  Giảm lag Discord Web trên điện thoại/PC, đổi acc an toàn và đồng bộ tới server Discord Voice Farm
// @match        https://discord.com/*
// @match        https://ptb.discord.com/*
// @match        https://canary.discord.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      localhost
// @connect      127.0.0.1
// @connect      *
// @run-at       document-end
// ==/UserScript==

(function () {
    "use strict";

    const KEY_ACCOUNTS = "dml_accounts_v2";
    const KEY_SETTINGS = "dml_settings_v2";
    const KEY_FAB_POS = "dml_fab_pos_v2";

    const DEFAULT_SETTINGS = {
        liteMode: true,
        hideMembers: true,
        staticImages: true,
        serverUrl: "",
        serverPassword: "",
        defaultGuildId: "",
        defaultChannelId: "",
        defaultProxy: "",
        defaultFarmGameTime: false,
    };

    const REQUEST_TIMEOUT_MS = 12000;
    const FAB_SIZE = 44;

    let switchingAccount = false;
    let openPauseKey = null;
    let openDeleteLocalIdx = null;
    let openDeleteRemoteName = null;

    function loadSettings() {
        try {
            const saved = GM_getValue(KEY_SETTINGS, {});
            const obj = saved && typeof saved === "object" ? saved : {};
            const merged = { ...DEFAULT_SETTINGS, ...obj };
            // Migrate legacy field names without hardcoding any domain.
            if (!merged.serverUrl && typeof obj.spaceifyUrl === "string") {
                merged.serverUrl = obj.spaceifyUrl;
            }
            if (!merged.serverPassword && typeof obj.spaceifyPassword === "string") {
                merged.serverPassword = obj.spaceifyPassword;
            }
            merged.defaultFarmGameTime = Boolean(merged.defaultFarmGameTime);
            return merged;
        } catch (_) {
            return { ...DEFAULT_SETTINGS };
        }
    }

    function saveSettings(s) {
        GM_setValue(KEY_SETTINGS, s);
    }

    function loadAccounts() {
        try {
            const list = GM_getValue(KEY_ACCOUNTS, []);
            return Array.isArray(list) ? list : [];
        } catch (_) {
            return [];
        }
    }

    function saveAccounts(list) {
        GM_setValue(KEY_ACCOUNTS, list);
    }

    function cleanToken(raw) {
        let t = String(raw || "").trim();
        t = t.replace(/^["'`]+|["'`]+$/g, "").trim();
        t = t.replace(/^(Bearer|Bot)\s+/i, "").trim();
        t = t.replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
        return t;
    }

    function isValidTokenFormat(raw) {
        const t = cleanToken(raw);
        if (!t || t.length < 30 || t.length > 200) return false;
        if (/^mfa\.[A-Za-z0-9_-]{20,}$/.test(t)) return true;
        const parts = t.split(".");
        if (parts.length !== 3) return false;
        return parts.every(p => p.length >= 4 && /^[A-Za-z0-9_-]+$/.test(p));
    }

    function maskToken(raw) {
        const t = cleanToken(raw);
        if (!t) return "(trống)";
        if (t.length <= 12) return "••••••••";
        return `${t.slice(0, 6)}…${t.slice(-4)}`;
    }

    function validateSnowflake(raw, label) {
        const v = String(raw || "").trim();
        if (!v) return { ok: true, value: "" };
        if (!/^\d{17,20}$/.test(v)) {
            return { ok: false, value: "", error: `${label} phải là ID số (17–20 chữ số).` };
        }
        return { ok: true, value: v };
    }

    function validateProxyUrl(raw) {
        const v = String(raw || "").trim();
        if (!v) return { ok: true, value: "" };
        if (/\s/.test(v)) {
            return { ok: false, value: "", error: "Proxy URL không được chứa khoảng trắng." };
        }
        try {
            const u = new URL(v);
            if (!/^(https?|socks5h?):$/.test(u.protocol)) {
                return { ok: false, value: "", error: "Proxy chỉ hỗ trợ http://, https://, socks5:// hoặc socks5h://." };
            }
            if (!u.hostname) {
                return { ok: false, value: "", error: "Proxy URL thiếu hostname." };
            }
            if (u.port) {
                const port = Number(u.port);
                if (!Number.isInteger(port) || port < 1 || port > 65535) {
                    return { ok: false, value: "", error: "Cổng proxy không hợp lệ (1–65535)." };
                }
            }
            return { ok: true, value: v };
        } catch (_) {
            return { ok: false, value: "", error: "Định dạng proxy không hợp lệ (vd: http://user:pass@host:port hoặc socks5://host:port)." };
        }
    }

    function isValidHostOnly(host) {
        if (!host) return false;
        const lower = host.toLowerCase();
        if (lower === "localhost") return true;
        if (/^\[[0-9a-fA-F:]+\]$/.test(host)) return true;
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
            return host.split(".").every(part => {
                const n = Number(part);
                return Number.isInteger(n) && n >= 0 && n <= 255;
            });
        }
        if (host.includes(".")) {
            const labels = host.split(".");
            if (labels.some(l => !l || l.length > 63 || !/^[a-zA-Z0-9-]+$/.test(l) || l.startsWith("-") || l.endsWith("-"))) {
                return false;
            }
            const tld = labels[labels.length - 1];
            return /^[a-zA-Z]{2,}$|^xn--[a-zA-Z0-9-]+$/.test(tld);
        }
        return false;
    }

    function normalizeServerUrl(raw) {
        const input = String(raw || "").trim();
        if (!input) {
            return { ok: false, url: "", error: "Chưa cấu hình địa chỉ server. Mở tab Server để nhập URL." };
        }
        if (/[\s\u0000-\u001f]/.test(input)) {
            return { ok: false, url: "", error: "URL server không được chứa khoảng trắng hoặc ký tự điều khiển." };
        }

        let candidate = input;
        let autoPrepended = false;
        const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input);
        if (hasScheme) {
            if (!/^https?:\/\//i.test(input)) {
                return { ok: false, url: "", error: "URL server chỉ hỗ trợ giao thức http:// hoặc https://." };
            }
        } else {
            if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) && !/^[a-zA-Z0-9.-]+:\d{1,5}(\/|$)/.test(input)) {
                return { ok: false, url: "", error: "URL server không hợp lệ. Ví dụ: http://<host>:<port>" };
            }
            candidate = `http://${input}`;
            autoPrepended = true;
        }

        try {
            const u = new URL(candidate);
            if (u.protocol !== "http:" && u.protocol !== "https:") {
                return { ok: false, url: "", error: "URL server chỉ hỗ trợ http:// hoặc https://." };
            }
            if (!isValidHostOnly(u.hostname)) {
                return { ok: false, url: "", error: "Tên miền hoặc IP server không hợp lệ. Ví dụ: http://<host>:<port>" };
            }
            if (u.port) {
                const port = Number(u.port);
                if (!Number.isInteger(port) || port < 1 || port > 65535) {
                    return { ok: false, url: "", error: "Cổng server không hợp lệ (1–65535)." };
                }
            }
            const cleanPath = u.pathname.replace(/\/+$/, "");
            return { ok: true, url: `${u.origin}${cleanPath}`, autoPrepended };
        } catch (_) {
            return { ok: false, url: "", error: "URL server không hợp lệ. Ví dụ: http://<host>:<port>" };
        }
    }

    function withLocalStorage(fn) {
        const iframe = document.createElement("iframe");
        iframe.style.display = "none";
        iframe.setAttribute("aria-hidden", "true");
        document.body.appendChild(iframe);
        let result = null;
        try {
            if (iframe.contentWindow && iframe.contentWindow.localStorage) {
                result = fn(iframe.contentWindow.localStorage);
            }
        } catch (_) {
            try {
                result = fn(window.localStorage);
            } catch (__) { }
        } finally {
            iframe.remove();
        }
        return result;
    }

    function getCurrentToken() {
        return cleanToken(withLocalStorage(ls => ls.getItem("token")));
    }

    function writeTokenOnce(expectedJson) {
        let wrote = false;
        let iframe = null;
        try {
            iframe = document.createElement("iframe");
            iframe.style.display = "none";
            iframe.setAttribute("aria-hidden", "true");
            document.body.appendChild(iframe);
            const ls = iframe.contentWindow && iframe.contentWindow.localStorage;
            if (ls) {
                ls.setItem("token", expectedJson);
                wrote = ls.getItem("token") === expectedJson;
            }
        } catch (_) {
            wrote = false;
        } finally {
            if (iframe) iframe.remove();
        }
        return wrote;
    }

    function switchAccountByToken(rawToken, onError) {
        if (switchingAccount) {
            return { ok: false, error: "Đang chuyển tài khoản, vui lòng đợi..." };
        }
        const token = cleanToken(rawToken);
        if (!token) {
            return { ok: false, error: "Token đang trống. Hãy dán hoặc chọn tài khoản trước." };
        }
        if (!isValidTokenFormat(token)) {
            return { ok: false, error: "Định dạng token không hợp lệ (cần dạng x.y.z hoặc mfa.xxx)." };
        }

        switchingAccount = true;
        const expected = JSON.stringify(token);
        const firstOk = writeTokenOnce(expected);

        setTimeout(() => {
            let finalOk = firstOk;
            if (!finalOk) {
                finalOk = writeTokenOnce(expected);
            } else {
                const stored = withLocalStorage(ls => ls.getItem("token"));
                if (stored !== expected) finalOk = writeTokenOnce(expected);
            }

            if (finalOk) {
                window.location.href = "/channels/@me";
                return;
            }

            // Fallback to window.localStorage if iframe access was restricted.
            try {
                window.localStorage.setItem("token", expected);
                window.location.href = "/channels/@me";
                return;
            } catch (_) {
                switchingAccount = false;
                if (typeof onError === "function") {
                    onError("Không ghi được token vào localStorage (trình duyệt đã chặn).");
                }
            }
        }, firstOk ? 80 : 140);

        return { ok: true };
    }

    function safeGoToLogin() {
        withLocalStorage(ls => {
            ls.removeItem("token");
            ls.removeItem("tokens");
            ls.removeItem("user_id_cache");
        });
        window.location.href = "/login";
    }

    async function fetchDiscordMe(token) {
        if (!isValidTokenFormat(token)) return null;
        try {
            const res = await fetch("https://discord.com/api/v9/users/@me", {
                headers: { Authorization: cleanToken(token) },
            });
            if (!res.ok) return null;
            return await res.json();
        } catch (_) {
            return null;
        }
    }

    function serverRequest(method, apiPath, body) {
        const cfg = loadSettings();
        const urlCheck = normalizeServerUrl(cfg.serverUrl);
        const pw = String(cfg.serverPassword || "").trim();

        return new Promise((resolve, reject) => {
            if (!urlCheck.ok) return reject(new Error(urlCheck.error));
            if (!pw) return reject(new Error("Chưa nhập mật khẩu web.password trong tab Server."));
            if (typeof GM_xmlhttpRequest !== "function") {
                return reject(new Error("Trình duyệt không hỗ trợ GM_xmlhttpRequest."));
            }

            GM_xmlhttpRequest({
                method,
                url: `${urlCheck.url}${apiPath}`,
                headers: {
                    "Content-Type": "application/json",
                    "X-Auth-Token": pw,
                },
                data: body !== undefined ? JSON.stringify(body) : undefined,
                timeout: REQUEST_TIMEOUT_MS,
                onload: res => {
                    let data = {};
                    try { data = JSON.parse(res.responseText || "{}"); } catch (_) { }
                    if (res.status >= 200 && res.status < 300) resolve(data);
                    else reject(new Error(data.error || `HTTP ${res.status}`));
                },
                onerror: () => reject(new Error("Không kết nối được tới server Voice Farm.")),
                ontimeout: () => reject(new Error("Hết thời gian kết nối tới server.")),
                onabort: () => reject(new Error("Yêu cầu kết nối đã bị hủy.")),
            });
        });
    }

    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs && typeof attrs === "object") {
            for (const [k, v] of Object.entries(attrs)) {
                if (v === undefined || v === null || v === false) continue;
                if (k === "className") node.className = String(v);
                else if (k === "textContent") node.textContent = String(v);
                else if (k === "checked") node.checked = Boolean(v);
                else if (k === "value") node.value = String(v);
                else if (k === "style") node.style.cssText = String(v);
                else node.setAttribute(k, v === true ? "" : String(v));
            }
        }
        if (Array.isArray(children)) {
            for (const child of children) {
                if (child === null || child === undefined || child === false) continue;
                node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
            }
        }
        return node;
    }

    function copyTextSafe(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
        }
        return Promise.resolve(fallbackCopy(text));
    }

    function fallbackCopy(text) {
        try {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            return ok;
        } catch (_) {
            return false;
        }
    }

    const liteStyle = document.createElement("style");
    liteStyle.id = "dml-lite-css";
    document.head.appendChild(liteStyle);

    function applyLiteMode() {
        const cfg = loadSettings();
        const rules = [];
        if (cfg.liteMode) {
            rules.push(`
                *:not(#dml-root):not(#dml-root *),
                *:not(#dml-root):not(#dml-root *)::before,
                *:not(#dml-root):not(#dml-root *)::after {
                    animation-duration: 0.001ms !important;
                    animation-iteration-count: 1 !important;
                    transition-duration: 0.001ms !important;
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                }
                [class*="avatarDecoration"],
                [class*="profileEffects"],
                [class*="premiumBackground"],
                [class*="shimmer"] {
                    display: none !important;
                }
            `);
        }
        if (cfg.hideMembers) {
            rules.push(`
                aside[class*="membersWrap"],
                div[class*="membersWrap"] {
                    display: none !important;
                }
            `);
        }
        liteStyle.textContent = rules.join("\n");
    }

    function freezeAnimatedMedia() {
        const cfg = loadSettings();
        if (!cfg.liteMode || !cfg.staticImages) return;
        const imgs = document.querySelectorAll('img[src*="cdn.discordapp.com"]');
        for (let i = 0; i < imgs.length; i++) {
            const img = imgs[i];
            const src = img.getAttribute("src") || "";
            if (!src) continue;
            if (!/\/(avatars|icons|banners|role-icons|stickers)\//.test(src)) continue;
            let next = src;
            if (next.includes(".gif")) next = next.replace(/\.gif(\?|$)/, ".webp$1");
            if (next.includes("animated=true")) next = next.replace("animated=true", "animated=false");
            if (next !== src) img.setAttribute("src", next);
        }
    }

    applyLiteMode();
    setInterval(freezeAnimatedMedia, 2500);

    const uiStyle = document.createElement("style");
    uiStyle.textContent = `
        #dml-root {
            --dml-bg: #0e1015;
            --dml-surface: #161922;
            --dml-surface2: #1d212d;
            --dml-border: #282d3e;
            --dml-text: #eef1f6;
            --dml-muted: #8e96aa;
            --dml-accent: #5865f2;
            --dml-cyan: #00a8fc;
            --dml-ok: #23a559;
            --dml-warn: #f0b232;
            --dml-err: #da373c;
            --dml-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
            font-size: 13px;
            line-height: 1.4;
            color: var(--dml-text);
        }
        #dml-root * { box-sizing: border-box; }
        #dml-fab {
            position: fixed;
            right: 12px;
            bottom: 78px;
            z-index: 999998;
            width: ${FAB_SIZE}px;
            height: ${FAB_SIZE}px;
            border-radius: 12px;
            background: var(--dml-accent);
            color: #fff;
            border: 1px solid rgba(255,255,255,0.22);
            font-size: 13px;
            font-weight: 800;
            letter-spacing: 0.4px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            box-shadow: 0 6px 18px rgba(0,0,0,0.48);
            user-select: none;
            touch-action: none;
        }
        #dml-fab:hover { filter: brightness(1.08); }
        #dml-overlay {
            position: fixed;
            inset: 0;
            z-index: 999999;
            background: rgba(5, 6, 9, 0.78);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 12px;
        }
        #dml-overlay.open { display: flex; }
        #dml-modal {
            width: 460px;
            max-width: 100%;
            max-height: 90vh;
            display: flex;
            flex-direction: column;
            background: var(--dml-surface);
            color: var(--dml-text);
            border: 1px solid var(--dml-border);
            border-radius: 12px;
            box-shadow: 0 14px 40px rgba(0,0,0,0.65);
            overflow: hidden;
        }
        .dml-head {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px 14px;
            background: var(--dml-bg);
            border-bottom: 1px solid var(--dml-border);
        }
        .dml-brand { display: flex; align-items: center; gap: 8px; }
        .dml-badge-logo {
            background: var(--dml-accent);
            color: #fff;
            font-size: 11px;
            font-weight: 800;
            padding: 3px 6px;
            border-radius: 6px;
            letter-spacing: 0.4px;
        }
        .dml-title { font-size: 14px; font-weight: 700; color: var(--dml-text); }
        .dml-ver { font-size: 11px; font-family: var(--dml-mono); color: var(--dml-muted); }
        .dml-close {
            background: var(--dml-surface2);
            border: 1px solid var(--dml-border);
            border-radius: 6px;
            color: var(--dml-muted);
            font-size: 14px;
            width: 30px;
            height: 30px;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .dml-close:hover { color: var(--dml-text); border-color: var(--dml-accent); }
        .dml-tabs {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 4px;
            background: var(--dml-bg);
            padding: 6px 12px 8px;
            border-bottom: 1px solid var(--dml-border);
        }
        .dml-tab {
            background: transparent;
            color: var(--dml-muted);
            border: 1px solid transparent;
            border-radius: 7px;
            padding: 8px 6px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
        }
        .dml-tab:hover { color: var(--dml-text); background: var(--dml-surface2); }
        .dml-tab.active {
            background: var(--dml-accent);
            color: #fff;
        }
        .dml-msg {
            margin: 10px 14px 0;
            padding: 7px 10px;
            background: var(--dml-bg);
            border: 1px solid var(--dml-border);
            border-left: 3px solid var(--dml-cyan);
            border-radius: 6px;
            font-size: 12px;
            color: var(--dml-text);
            word-break: break-word;
            min-height: 32px;
            display: flex;
            align-items: center;
        }
        .dml-msg.ok { border-left-color: var(--dml-ok); color: #8cf0b2; }
        .dml-msg.err { border-left-color: var(--dml-err); color: #ff9c9f; }
        .dml-msg.warn { border-left-color: var(--dml-warn); color: #fbd276; }
        .dml-body {
            padding: 12px 14px 14px;
            overflow-y: auto;
            flex: 1;
        }
        .dml-section {
            background: var(--dml-bg);
            border: 1px solid var(--dml-border);
            border-radius: 9px;
            padding: 10px;
            margin-bottom: 10px;
        }
        .dml-sec-title {
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            color: var(--dml-muted);
            margin-bottom: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .dml-label {
            display: block;
            font-size: 11px;
            color: var(--dml-muted);
            margin-bottom: 4px;
            font-weight: 600;
        }
        .dml-input {
            width: 100%;
            background: var(--dml-surface);
            color: var(--dml-text);
            border: 1px solid var(--dml-border);
            border-radius: 7px;
            padding: 8px 10px;
            font-size: 13px;
            outline: none;
            margin-bottom: 8px;
        }
        .dml-input.mono { font-family: var(--dml-mono); font-size: 12px; }
        .dml-input:focus { border-color: var(--dml-accent); }
        .dml-input-group {
            display: flex;
            gap: 6px;
            align-items: stretch;
            margin-bottom: 8px;
        }
        .dml-input-group .dml-input { margin-bottom: 0; flex: 1; min-width: 0; }
        .dml-grid2 {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
        }
        .dml-row {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            align-items: center;
            margin-bottom: 8px;
        }
        .dml-row:last-child { margin-bottom: 0; }
        .dml-btn {
            flex: 1;
            min-height: 34px;
            background: var(--dml-accent);
            color: #fff;
            border: 1px solid transparent;
            border-radius: 7px;
            padding: 7px 10px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
        }
        .dml-btn:hover { filter: brightness(1.08); }
        .dml-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .dml-btn.sec { background: var(--dml-surface2); border-color: var(--dml-border); color: var(--dml-text); }
        .dml-btn.ok { background: var(--dml-ok); color: #fff; }
        .dml-btn.warn { background: var(--dml-warn); color: #111318; }
        .dml-btn.err { background: var(--dml-err); color: #fff; }
        .dml-btn.sm { flex: 0 0 auto; min-height: 28px; padding: 4px 9px; font-size: 11px; }
        .dml-list {
            max-height: 240px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .dml-item {
            background: var(--dml-surface);
            border: 1px solid var(--dml-border);
            border-radius: 8px;
            padding: 8px 10px;
            display: flex;
            flex-direction: column;
            gap: 7px;
        }
        .dml-item-top {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .dml-item-meta { min-width: 0; flex: 1; }
        .dml-item-name {
            font-size: 13px;
            font-weight: 700;
            color: var(--dml-text);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .dml-item-sub {
            font-size: 11px;
            font-family: var(--dml-mono);
            color: var(--dml-muted);
            word-break: break-word;
        }
        .dml-pill {
            display: inline-block;
            font-size: 10px;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 5px;
            text-transform: uppercase;
            margin-right: 5px;
            font-family: system-ui, sans-serif;
            letter-spacing: 0.3px;
        }
        .dml-pill.ok { background: rgba(35,165,89,0.2); color: #6be89c; border: 1px solid rgba(35,165,89,0.45); }
        .dml-pill.warn { background: rgba(240,178,50,0.2); color: #fbd276; border: 1px solid rgba(240,178,50,0.45); }
        .dml-pill.err { background: rgba(218,55,60,0.2); color: #ff9c9f; border: 1px solid rgba(218,55,60,0.45); }
        .dml-pill.muted { background: var(--dml-surface2); color: var(--dml-muted); border: 1px solid var(--dml-border); }
        .dml-inline-box {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
            background: var(--dml-bg);
            border: 1px solid var(--dml-border);
            border-radius: 7px;
            padding: 7px 8px;
            font-size: 12px;
        }
        .dml-inline-box .dml-input { margin: 0; width: 92px; padding: 5px 7px; min-height: 28px; }
        .dml-switch {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            background: var(--dml-surface);
            border: 1px solid var(--dml-border);
            border-radius: 8px;
            padding: 9px 11px;
            margin-bottom: 7px;
            font-size: 12.5px;
            cursor: pointer;
        }
        .dml-switch:last-child { margin-bottom: 0; }
        .dml-switch input[type="checkbox"] {
            width: 17px;
            height: 17px;
            accent-color: var(--dml-accent);
            flex: 0 0 auto;
        }
        .dml-summary {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 6px;
            margin-bottom: 8px;
        }
        .dml-stat {
            background: var(--dml-surface);
            border: 1px solid var(--dml-border);
            border-radius: 7px;
            padding: 6px 4px;
            text-align: center;
        }
        .dml-stat-val { font-family: var(--dml-mono); font-size: 14px; font-weight: 700; }
        .dml-stat-lbl { font-size: 10px; color: var(--dml-muted); }
        .dml-hint { font-size: 11px; color: var(--dml-muted); line-height: 1.45; }
        .dml-hide { display: none !important; }
        @media (max-width: 520px) {
            #dml-overlay { align-items: flex-end; padding: 0; }
            #dml-modal {
                width: 100%;
                max-height: 92vh;
                border-radius: 14px 14px 0 0;
                border-bottom: none;
                padding-bottom: env(safe-area-inset-bottom, 0px);
            }
            .dml-grid2 { grid-template-columns: 1fr; gap: 0; }
            .dml-btn { min-height: 38px; }
            .dml-btn.sm { min-height: 32px; padding: 5px 10px; }
        }
    `;
    document.head.appendChild(uiStyle);

    const root = el("div", { id: "dml-root" });
    document.body.appendChild(root);

    const fab = el("button", {
        id: "dml-fab",
        type: "button",
        title: "Mở Discord Lite & Voice Farm (Alt+T)",
        textContent: "VF",
    });
    root.appendChild(fab);

    function clampFabPosition(x, y) {
        const maxX = Math.max(4, window.innerWidth - FAB_SIZE - 4);
        const maxY = Math.max(4, window.innerHeight - FAB_SIZE - 4);
        return {
            x: Math.max(4, Math.min(maxX, x)),
            y: Math.max(4, Math.min(maxY, y)),
        };
    }

    function applyFabPos(x, y) {
        const p = clampFabPosition(x, y);
        fab.style.left = `${p.x}px`;
        fab.style.top = `${p.y}px`;
        fab.style.right = "auto";
        fab.style.bottom = "auto";
        return p;
    }

    try {
        const pos = GM_getValue(KEY_FAB_POS, null);
        if (pos && typeof pos.x === "number" && typeof pos.y === "number") {
            applyFabPos(pos.x, pos.y);
        }
    } catch (_) { }

    window.addEventListener("resize", () => {
        if (fab.style.left && fab.style.top) {
            const rect = fab.getBoundingClientRect();
            applyFabPos(rect.left, rect.top);
        }
    });

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    function onDragStart(cx, cy) {
        const rect = fab.getBoundingClientRect();
        dragging = true;
        moved = false;
        startX = cx;
        startY = cy;
        origX = rect.left;
        origY = rect.top;
    }

    function onDragMove(cx, cy) {
        if (!dragging) return;
        const dx = cx - startX;
        const dy = cy - startY;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
        if (!moved) return;
        applyFabPos(origX + dx, origY + dy);
    }

    function onDragEnd() {
        if (!dragging) return;
        dragging = false;
        if (moved) {
            const rect = fab.getBoundingClientRect();
            GM_setValue(KEY_FAB_POS, { x: rect.left, y: rect.top });
        } else {
            openModal();
        }
    }

    fab.addEventListener("mousedown", e => onDragStart(e.clientX, e.clientY));
    window.addEventListener("mousemove", e => onDragMove(e.clientX, e.clientY));
    window.addEventListener("mouseup", onDragEnd);
    fab.addEventListener("touchstart", e => {
        if (e.touches[0]) onDragStart(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchmove", e => {
        if (dragging && e.touches[0]) onDragMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchend", onDragEnd);

    // Build modal entirely with safe DOM builders (zero innerHTML / zero XSS).
    const btnClose = el("button", { className: "dml-close", type: "button", title: "Đóng (Esc)", textContent: "×" });
    const tabAcc = el("button", { className: "dml-tab active", type: "button", "data-tab": "acc", textContent: "Tài khoản" });
    const tabSrv = el("button", { className: "dml-tab", type: "button", "data-tab": "srv", textContent: "Server" });
    const tabLite = el("button", { className: "dml-tab", type: "button", "data-tab": "lite", textContent: "Giảm lag" });
    const msgEl = el("div", { className: "dml-msg", textContent: "Phím tắt PC: Alt + T · Kéo nút VF để đổi vị trí" });

    // Account tab elements
    const btnSaveCur = el("button", { className: "dml-btn ok", type: "button", textContent: "Lưu acc đang mở" });
    const btnSafeNew = el("button", { className: "dml-btn warn", type: "button", textContent: "Acc mới (An toàn)" });
    const btnPushCur = el("button", { className: "dml-btn sec", type: "button", textContent: "Đẩy acc hiện tại" });
    const btnCopyJson = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Copy JSON" });
    const tokenInput = el("input", { className: "dml-input mono", type: "password", placeholder: "Dán token thủ công...", autocomplete: "off" });
    const btnToggleToken = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Hiện" });
    const nameInput = el("input", { className: "dml-input", type: "text", placeholder: "Tên gợi nhớ (vd: Acc2)", style: "margin:0;flex:1" });
    const btnLoginManual = el("button", { className: "dml-btn sm", type: "button", textContent: "Vào" });
    const btnSaveManual = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Lưu" });
    const accListEl = el("div", { className: "dml-list" });
    const btnQuickPushOpts = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Cấu hình đẩy" });

    const paneAcc = el("div", { id: "dml-pane-acc" }, [
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title" }, [
                el("span", { textContent: "Thao tác nhanh" }),
                btnQuickPushOpts,
            ]),
            el("div", { className: "dml-row" }, [btnSaveCur, btnSafeNew]),
            el("div", { className: "dml-row" }, [btnPushCur, btnCopyJson]),
        ]),
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Thêm / Chuyển bằng Token" }),
            el("div", { className: "dml-input-group" }, [tokenInput, btnToggleToken]),
            el("div", { className: "dml-row" }, [nameInput, btnLoginManual, btnSaveManual]),
        ]),
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Tài khoản đã lưu trên máy" }),
            accListEl,
        ]),
    ]);

    // Server tab elements
    const srvUrlInput = el("input", { className: "dml-input mono", type: "text", placeholder: "http://<host>:<port>", autocomplete: "off" });
    const srvPwInput = el("input", { className: "dml-input mono", type: "password", placeholder: "Mật khẩu web.password", autocomplete: "off" });
    const btnTogglePw = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Hiện" });
    const btnSrvSave = el("button", { className: "dml-btn ok", type: "button", textContent: "Lưu & Kết nối" });
    const btnSrvRefresh = el("button", { className: "dml-btn sec", type: "button", textContent: "Tải trạng thái" });
    const btnSrvRoll = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Đổi game" });

    const pushGuildInput = el("input", { className: "dml-input mono", type: "text", placeholder: "Tuỳ chọn (bỏ trống = mặc định server)" });
    const pushChannelInput = el("input", { className: "dml-input mono", type: "text", placeholder: "Tuỳ chọn (bỏ trống = mặc định server)" });
    const pushProxyInput = el("input", { className: "dml-input mono", type: "text", placeholder: "http:// | https:// | socks5:// (tuỳ chọn)", autocomplete: "off" });
    const pushFarmToggle = el("input", { type: "checkbox" });
    const btnPushCfgSave = el("button", { className: "dml-btn sec", type: "button", textContent: "Lưu cấu hình đẩy" });

    const statTotal = el("div", { className: "dml-stat-val", textContent: "0" });
    const statVoice = el("div", { className: "dml-stat-val", textContent: "0", style: "color:var(--dml-ok)" });
    const statLive = el("div", { className: "dml-stat-val", textContent: "0", style: "color:var(--dml-cyan)" });
    const statWarn = el("div", { className: "dml-stat-val", textContent: "0", style: "color:var(--dml-warn)" });
    const srvListEl = el("div", { className: "dml-list" });

    const paneSrv = el("div", { id: "dml-pane-srv", className: "dml-hide" }, [
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Kết nối Server Voice Farm" }),
            el("label", { className: "dml-label", textContent: "Địa chỉ Server (URL)" }),
            srvUrlInput,
            el("label", { className: "dml-label", textContent: "Mật khẩu Dashboard (X-Auth-Token)" }),
            el("div", { className: "dml-input-group" }, [srvPwInput, btnTogglePw]),
            el("div", { className: "dml-row" }, [btnSrvSave, btnSrvRefresh, btnSrvRoll]),
        ]),
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Tuỳ chọn khi đẩy tài khoản (Push)" }),
            el("div", { className: "dml-grid2" }, [
                el("div", {}, [
                    el("label", { className: "dml-label", textContent: "Guild ID" }),
                    pushGuildInput,
                ]),
                el("div", {}, [
                    el("label", { className: "dml-label", textContent: "Channel ID" }),
                    pushChannelInput,
                ]),
            ]),
            el("label", { className: "dml-label", textContent: "Proxy (không bắt buộc)" }),
            pushProxyInput,
            el("label", { className: "dml-switch", style: "margin-bottom:8px" }, [
                el("span", { textContent: "Bật farm giờ chơi (farmGameTime)" }),
                pushFarmToggle,
            ]),
            el("div", { className: "dml-row" }, [btnPushCfgSave]),
        ]),
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Trạng thái tài khoản trên Server" }),
            el("div", { className: "dml-summary" }, [
                el("div", { className: "dml-stat" }, [statTotal, el("div", { className: "dml-stat-lbl", textContent: "Tổng" })]),
                el("div", { className: "dml-stat" }, [statVoice, el("div", { className: "dml-stat-lbl", textContent: "Voice" })]),
                el("div", { className: "dml-stat" }, [statLive, el("div", { className: "dml-stat-lbl", textContent: "LIVE" })]),
                el("div", { className: "dml-stat" }, [statWarn, el("div", { className: "dml-stat-lbl", textContent: "Tạm/Lỗi" })]),
            ]),
            srvListEl,
        ]),
    ]);

    // Lite tab elements
    const optLite = el("input", { type: "checkbox" });
    const optMembers = el("input", { type: "checkbox" });
    const optStatic = el("input", { type: "checkbox" });

    const paneLite = el("div", { id: "dml-pane-lite", className: "dml-hide" }, [
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Tối ưu hiệu năng Discord Web" }),
            el("label", { className: "dml-switch" }, [
                el("span", { textContent: "Chế độ Lite (tắt animation, blur & Nitro effects)" }),
                optLite,
            ]),
            el("label", { className: "dml-switch" }, [
                el("span", { textContent: "Ẩn cột danh sách thành viên" }),
                optMembers,
            ]),
            el("label", { className: "dml-switch" }, [
                el("span", { textContent: "Ép avatar/banner/sticker động thành ảnh tĩnh" }),
                optStatic,
            ]),
        ]),
        el("div", { className: "dml-section" }, [
            el("div", { className: "dml-sec-title", textContent: "Mẹo sử dụng" }),
            el("div", {
                className: "dml-hint",
                textContent: "Nhấn Alt + T trên PC để mở/đóng nhanh, Esc để đóng. Trên điện thoại có thể kéo nút VF tới vị trí bất kỳ. Luôn dùng nút 'Acc mới (An toàn)' thay vì đăng xuất thường để tránh vô hiệu hóa token cũ.",
            }),
        ]),
    ]);

    const modal = el("div", { id: "dml-modal", role: "dialog", "aria-modal": "true" }, [
        el("div", { className: "dml-head" }, [
            el("div", { className: "dml-brand" }, [
                el("span", { className: "dml-badge-logo", textContent: "VF" }),
                el("span", { className: "dml-title", textContent: "Voice Farm & Lite" }),
                el("span", { className: "dml-ver", textContent: "v2.1.0" }),
            ]),
            btnClose,
        ]),
        el("div", { className: "dml-tabs" }, [tabAcc, tabSrv, tabLite]),
        msgEl,
        el("div", { className: "dml-body" }, [paneAcc, paneSrv, paneLite]),
    ]);

    const overlay = el("div", { id: "dml-overlay" }, [modal]);
    root.appendChild(overlay);

    const tabs = [tabAcc, tabSrv, tabLite];

    function setMsg(text, tone = "info") {
        msgEl.textContent = text;
        msgEl.className = "dml-msg";
        if (tone === "ok" || tone === "err" || tone === "warn") {
            msgEl.classList.add(tone);
        }
    }

    function readAndValidatePushConfig() {
        const gCheck = validateSnowflake(pushGuildInput.value, "Guild ID");
        if (!gCheck.ok) return { ok: false, error: gCheck.error };
        const cCheck = validateSnowflake(pushChannelInput.value, "Channel ID");
        if (!cCheck.ok) return { ok: false, error: cCheck.error };
        const pCheck = validateProxyUrl(pushProxyInput.value);
        if (!pCheck.ok) return { ok: false, error: pCheck.error };
        return {
            ok: true,
            config: {
                guildId: gCheck.value,
                channelId: cCheck.value,
                proxy: pCheck.value,
                farmGameTime: Boolean(pushFarmToggle.checked),
            },
        };
    }

    function savePushConfigToStorage(showMsg) {
        const check = readAndValidatePushConfig();
        if (!check.ok) {
            setMsg(check.error, "err");
            return null;
        }
        const cfg = loadSettings();
        cfg.defaultGuildId = check.config.guildId;
        cfg.defaultChannelId = check.config.channelId;
        cfg.defaultProxy = check.config.proxy;
        cfg.defaultFarmGameTime = check.config.farmGameTime;
        saveSettings(cfg);
        if (showMsg) setMsg("Đã lưu cấu hình đẩy tài khoản.", "ok");
        return check.config;
    }

    function buildUpsertPayload(name, token) {
        const check = readAndValidatePushConfig();
        if (!check.ok) return { ok: false, error: check.error };
        const payload = {
            name,
            token,
            farmGameTime: check.config.farmGameTime,
        };
        if (check.config.guildId) payload.guildId = check.config.guildId;
        if (check.config.channelId) payload.channelId = check.config.channelId;
        if (check.config.proxy) payload.proxy = check.config.proxy;
        return { ok: true, payload };
    }

    function switchTab(tab) {
        tabs.forEach(btn => btn.classList.toggle("active", btn.getAttribute("data-tab") === tab));
        paneAcc.classList.toggle("dml-hide", tab !== "acc");
        paneSrv.classList.toggle("dml-hide", tab !== "srv");
        paneLite.classList.toggle("dml-hide", tab !== "lite");
        if (tab === "srv") {
            const cfg = loadSettings();
            if (cfg.serverUrl && cfg.serverPassword) loadServerStatus();
            else setMsg("Nhập URL server (vd: http://<host>:<port>) và mật khẩu rồi bấm Lưu & Kết nối.", "warn");
        }
    }

    function renderSavedAccounts() {
        accListEl.textContent = "";
        const list = loadAccounts();
        if (list.length === 0) {
            accListEl.appendChild(el("div", { className: "dml-hint", textContent: "Chưa có tài khoản nào được lưu trên máy." }));
            return;
        }

        list.forEach((acc, index) => {
            const safeToken = cleanToken(acc.token);
            const btnGo = el("button", { className: "dml-btn sm", type: "button", textContent: "Vào" });
            btnGo.addEventListener("click", () => {
                const res = switchAccountByToken(safeToken, err => setMsg(err, "err"));
                if (!res.ok) setMsg(res.error, "err");
                else setMsg(`Đang chuyển sang ${acc.name}...`, "ok");
            });

            const btnPush = el("button", { className: "dml-btn ok sm", type: "button", textContent: "Đẩy" });
            btnPush.addEventListener("click", async () => {
                const built = buildUpsertPayload(acc.name, safeToken);
                if (!built.ok) return setMsg(built.error, "err");
                try {
                    setMsg(`Đang đẩy ${acc.name} lên server...`);
                    const r = await serverRequest("POST", "/api/account/upsert", built.payload);
                    setMsg(r.message || `Đã đẩy ${acc.name} thành công.`, "ok");
                } catch (e) {
                    setMsg(e.message, "err");
                }
            });

            const btnDel = el("button", { className: "dml-btn err sm", type: "button", textContent: "Xóa" });
            btnDel.addEventListener("click", () => {
                openDeleteLocalIdx = openDeleteLocalIdx === index ? null : index;
                renderSavedAccounts();
            });

            const children = [
                el("div", { className: "dml-item-top" }, [
                    el("div", { className: "dml-item-meta" }, [
                        el("div", { className: "dml-item-name", textContent: acc.name || `Acc${index + 1}` }),
                        el("div", {
                            className: "dml-item-sub",
                            textContent: acc.username ? `@${acc.username} · ${maskToken(safeToken)}` : maskToken(safeToken),
                        }),
                    ]),
                    el("div", { className: "dml-row", style: "margin:0;flex:0 0 auto" }, [btnGo, btnPush, btnDel]),
                ]),
            ];

            if (openDeleteLocalIdx === index) {
                const btnYes = el("button", { className: "dml-btn err sm", type: "button", textContent: "Xác nhận xóa" });
                const btnNo = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Hủy" });
                btnYes.addEventListener("click", () => {
                    const updated = loadAccounts().filter((_, i) => i !== index);
                    saveAccounts(updated);
                    openDeleteLocalIdx = null;
                    renderSavedAccounts();
                    setMsg(`Đã xóa ${acc.name} khỏi danh sách cục bộ.`, "ok");
                });
                btnNo.addEventListener("click", () => {
                    openDeleteLocalIdx = null;
                    renderSavedAccounts();
                });
                children.push(el("div", { className: "dml-inline-box" }, [
                    el("span", { textContent: `Xóa "${acc.name}" khỏi máy?`, style: "flex:1" }),
                    btnYes,
                    btnNo,
                ]));
            }

            accListEl.appendChild(el("div", { className: "dml-item" }, children));
        });
    }

    function statusBadgeInfo(a) {
        if (a.paused) return { cls: "warn", label: "Tạm ngắt" };
        if (a.authFailed) return { cls: "err", label: "Lỗi token" };
        if (a.inVoice) return { cls: "ok", label: a.streaming ? "Voice+LIVE" : "Voice" };
        return { cls: "muted", label: "Chờ" };
    }

    function renderRemoteAccounts(accs) {
        srvListEl.textContent = "";
        let voiceCount = 0;
        let liveCount = 0;
        let warnCount = 0;

        for (const a of accs) {
            if (a.inVoice) voiceCount++;
            if (a.streaming) liveCount++;
            if (a.paused || a.authFailed) warnCount++;
        }

        statTotal.textContent = String(accs.length);
        statVoice.textContent = String(voiceCount);
        statLive.textContent = String(liveCount);
        statWarn.textContent = String(warnCount);

        if (accs.length === 0) {
            srvListEl.appendChild(el("div", { className: "dml-hint", textContent: "Chưa có tài khoản nào trên server." }));
            return;
        }

        accs.forEach(a => {
            const st = statusBadgeInfo(a);
            const btnToggle = el("button", {
                className: a.paused ? "dml-btn ok sm" : "dml-btn warn sm",
                type: "button",
                textContent: a.paused ? "Quay lại" : "Tạm ngắt",
            });
            btnToggle.addEventListener("click", async () => {
                if (a.paused) {
                    try {
                        await serverRequest("POST", "/api/account/resume", { name: a.name });
                        setMsg(`Đã cho ${a.name} quay lại.`, "ok");
                        loadServerStatus();
                    } catch (e) {
                        setMsg(e.message, "err");
                    }
                } else {
                    openDeleteRemoteName = null;
                    openPauseKey = openPauseKey === a.name ? null : a.name;
                    renderRemoteAccounts(accs);
                }
            });

            const btnRejoin = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Vào lại" });
            btnRejoin.addEventListener("click", async () => {
                try {
                    const r = await serverRequest("POST", "/api/account/rejoin", { name: a.name });
                    setMsg(r.message || `Đã yêu cầu ${a.name} vào lại voice.`, "ok");
                    loadServerStatus();
                } catch (e) {
                    setMsg(e.message, "err");
                }
            });

            const btnDel = el("button", { className: "dml-btn err sm", type: "button", textContent: "Xóa" });
            btnDel.addEventListener("click", () => {
                openPauseKey = null;
                openDeleteRemoteName = openDeleteRemoteName === a.name ? null : a.name;
                renderRemoteAccounts(accs);
            });

            const subChildren = [
                el("span", { className: `dml-pill ${st.cls}`, textContent: st.label }),
                el("span", { textContent: a.activity || "—" }),
            ];

            const cardChildren = [
                el("div", { className: "dml-item-top" }, [
                    el("div", { className: "dml-item-meta" }, [
                        el("div", {
                            className: "dml-item-name",
                            textContent: `${a.name}${a.username ? " (@" + a.username + ")" : ""}`,
                        }),
                        el("div", { className: "dml-item-sub" }, subChildren),
                    ]),
                    el("div", { className: "dml-row", style: "margin:0;flex:0 0 auto" }, [btnToggle, btnRejoin, btnDel]),
                ]),
            ];

            if (openPauseKey === a.name && !a.paused) {
                const minsInput = el("input", {
                    className: "dml-input mono",
                    type: "number",
                    min: "0",
                    step: "1",
                    value: "60",
                    placeholder: "Phút",
                });
                const btnApplyPause = el("button", { className: "dml-btn warn sm", type: "button", textContent: "Áp dụng" });
                const btnCancelPause = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Hủy" });
                btnApplyPause.addEventListener("click", async () => {
                    const mins = Number(minsInput.value);
                    if (!Number.isFinite(mins) || mins < 0) {
                        return setMsg("Số phút tạm ngắt phải >= 0 (0 = đến khi bật lại).", "err");
                    }
                    try {
                        await serverRequest("POST", "/api/account/pause", { name: a.name, minutes: Math.floor(mins) });
                        openPauseKey = null;
                        setMsg(mins > 0 ? `Đã tạm ngắt ${a.name} trong ${Math.floor(mins)} phút.` : `Đã tạm ngắt ${a.name}.`, "ok");
                        loadServerStatus();
                    } catch (e) {
                        setMsg(e.message, "err");
                    }
                });
                btnCancelPause.addEventListener("click", () => {
                    openPauseKey = null;
                    renderRemoteAccounts(accs);
                });
                cardChildren.push(el("div", { className: "dml-inline-box" }, [
                    el("span", { textContent: "Phút (0 = vô hạn):" }),
                    minsInput,
                    btnApplyPause,
                    btnCancelPause,
                ]));
            }

            if (openDeleteRemoteName === a.name) {
                const btnYesDel = el("button", { className: "dml-btn err sm", type: "button", textContent: "Xác nhận xóa" });
                const btnNoDel = el("button", { className: "dml-btn sec sm", type: "button", textContent: "Hủy" });
                btnYesDel.addEventListener("click", async () => {
                    try {
                        await serverRequest("POST", "/api/account/delete", { name: a.name });
                        openDeleteRemoteName = null;
                        setMsg(`Đã xóa ${a.name} trên server.`, "ok");
                        loadServerStatus();
                    } catch (e) {
                        setMsg(e.message, "err");
                    }
                });
                btnNoDel.addEventListener("click", () => {
                    openDeleteRemoteName = null;
                    renderRemoteAccounts(accs);
                });
                cardChildren.push(el("div", { className: "dml-inline-box" }, [
                    el("span", { textContent: `Xóa "${a.name}" khỏi server?`, style: "flex:1" }),
                    btnYesDel,
                    btnNoDel,
                ]));
            }

            srvListEl.appendChild(el("div", { className: "dml-item" }, cardChildren));
        });
    }

    async function loadServerStatus() {
        srvListEl.textContent = "";
        try {
            const d = await serverRequest("GET", "/api/status");
            const accs = Array.isArray(d.accounts) ? d.accounts : [];
            setMsg(`Server Online: ${accs.length} tài khoản${d.platform ? " · " + d.platform : ""}`, "ok");
            renderRemoteAccounts(accs);
        } catch (e) {
            statTotal.textContent = "0";
            statVoice.textContent = "0";
            statLive.textContent = "0";
            statWarn.textContent = "0";
            srvListEl.appendChild(el("div", { className: "dml-hint", textContent: e.message }));
            setMsg(e.message, "err");
        }
    }

    function openModal() {
        const cfg = loadSettings();
        srvUrlInput.value = cfg.serverUrl || "";
        srvPwInput.value = cfg.serverPassword || "";
        pushGuildInput.value = cfg.defaultGuildId || "";
        pushChannelInput.value = cfg.defaultChannelId || "";
        pushProxyInput.value = cfg.defaultProxy || "";
        pushFarmToggle.checked = Boolean(cfg.defaultFarmGameTime);
        optLite.checked = Boolean(cfg.liteMode);
        optMembers.checked = Boolean(cfg.hideMembers);
        optStatic.checked = Boolean(cfg.staticImages);
        openPauseKey = null;
        openDeleteLocalIdx = null;
        openDeleteRemoteName = null;
        renderSavedAccounts();
        overlay.classList.add("open");
    }

    function closeModal() {
        overlay.classList.remove("open");
    }

    tabs.forEach(btn => btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab"))));
    btnClose.addEventListener("click", closeModal);
    btnQuickPushOpts.addEventListener("click", () => switchTab("srv"));
    overlay.addEventListener("click", e => { if (e.target === overlay) closeModal(); });

    btnToggleToken.addEventListener("click", () => {
        const show = tokenInput.type === "password";
        tokenInput.type = show ? "text" : "password";
        btnToggleToken.textContent = show ? "Ẩn" : "Hiện";
    });

    btnTogglePw.addEventListener("click", () => {
        const show = srvPwInput.type === "password";
        srvPwInput.type = show ? "text" : "password";
        btnTogglePw.textContent = show ? "Ẩn" : "Hiện";
    });

    btnSaveCur.addEventListener("click", async () => {
        const token = getCurrentToken();
        if (!token) return setMsg("Chưa đăng nhập tài khoản Discord nào.", "err");
        if (!isValidTokenFormat(token)) return setMsg("Token đang mở không đúng định dạng hợp lệ.", "err");
        setMsg("Đang lấy thông tin tài khoản hiện tại...");
        const me = await fetchDiscordMe(token);
        const list = loadAccounts();
        const customName = nameInput.value.trim();
        const name = customName || (me && me.username) || `Acc${list.length + 1}`;
        const existing = list.find(a => a.token === token || (a.name || "").toLowerCase() === name.toLowerCase());
        if (existing) {
            existing.name = name;
            existing.token = token;
            if (me && me.username) existing.username = me.username;
        } else {
            list.push({ name, token, username: me && me.username ? me.username : "" });
        }
        saveAccounts(list);
        nameInput.value = "";
        renderSavedAccounts();
        setMsg(`Đã lưu ${name} (không ảnh hưởng token cũ).`, "ok");
    });

    btnSafeNew.addEventListener("click", () => {
        setMsg("Đang mở trang đăng nhập sạch (giữ nguyên token cũ)...", "warn");
        safeGoToLogin();
    });

    btnPushCur.addEventListener("click", async () => {
        const token = getCurrentToken();
        if (!token) return setMsg("Chưa đăng nhập tài khoản Discord nào.", "err");
        if (!isValidTokenFormat(token)) return setMsg("Token hiện tại không đúng định dạng.", "err");
        const pushCheck = readAndValidatePushConfig();
        if (!pushCheck.ok) return setMsg(pushCheck.error, "err");

        setMsg("Đang lấy tên và đẩy tài khoản hiện tại lên server...");
        const me = await fetchDiscordMe(token);
        const name = nameInput.value.trim() || (me && me.username) || `Acc${Date.now().toString().slice(-3)}`;
        const built = buildUpsertPayload(name, token);
        if (!built.ok) return setMsg(built.error, "err");
        try {
            const r = await serverRequest("POST", "/api/account/upsert", built.payload);
            setMsg(r.message || `Đã đẩy ${name} lên server.`, "ok");
        } catch (e) {
            setMsg(e.message, "err");
        }
    });

    btnCopyJson.addEventListener("click", async () => {
        const raw = cleanToken(tokenInput.value) || getCurrentToken();
        if (!raw) return setMsg("Không có token để copy.", "err");
        if (!isValidTokenFormat(raw)) return setMsg("Token không đúng định dạng hợp lệ.", "err");
        const pushCheck = readAndValidatePushConfig();
        if (!pushCheck.ok) return setMsg(pushCheck.error, "err");

        const me = await fetchDiscordMe(raw);
        const name = nameInput.value.trim() || (me && me.username) || "AccNew";
        const obj = { name, token: raw, status: "online", farmGameTime: pushCheck.config.farmGameTime };
        if (pushCheck.config.guildId) obj.guildId = pushCheck.config.guildId;
        if (pushCheck.config.channelId) obj.channelId = pushCheck.config.channelId;
        if (pushCheck.config.proxy) obj.proxy = pushCheck.config.proxy;

        const ok = await copyTextSafe(JSON.stringify(obj, null, 2));
        setMsg(ok ? `Đã copy JSON cho ${name}.` : "Trình duyệt chặn truy cập clipboard.", ok ? "ok" : "err");
    });

    btnLoginManual.addEventListener("click", () => {
        const res = switchAccountByToken(tokenInput.value, err => setMsg(err, "err"));
        if (!res.ok) return setMsg(res.error, "err");
        setMsg("Đang đăng nhập bằng token...", "ok");
    });

    btnSaveManual.addEventListener("click", () => {
        const token = cleanToken(tokenInput.value);
        if (!token) return setMsg("Hãy dán token cần lưu.", "err");
        if (!isValidTokenFormat(token)) return setMsg("Định dạng token không hợp lệ (x.y.z hoặc mfa.xxx).", "err");
        const list = loadAccounts();
        const name = nameInput.value.trim() || `Acc${list.length + 1}`;
        const existing = list.find(a => (a.name || "").toLowerCase() === name.toLowerCase());
        if (existing) existing.token = token;
        else list.push({ name, token, username: "" });
        saveAccounts(list);
        tokenInput.value = "";
        nameInput.value = "";
        renderSavedAccounts();
        setMsg(`Đã lưu ${name}.`, "ok");
    });

    btnSrvSave.addEventListener("click", () => {
        const urlCheck = normalizeServerUrl(srvUrlInput.value);
        if (!urlCheck.ok) {
            return setMsg(urlCheck.error, "err");
        }
        const pw = srvPwInput.value.trim();
        if (!pw) {
            return setMsg("Hãy nhập mật khẩu web.password.", "err");
        }
        const pushCfg = savePushConfigToStorage(false);
        if (!pushCfg) return;

        const cfg = loadSettings();
        cfg.serverUrl = urlCheck.url;
        cfg.serverPassword = pw;
        saveSettings(cfg);
        srvUrlInput.value = urlCheck.url;
        if (urlCheck.autoPrepended) {
            setMsg(`Đã tự chuẩn hóa URL thành ${urlCheck.url}, đang kiểm tra...`, "warn");
        }
        loadServerStatus();
    });

    btnPushCfgSave.addEventListener("click", () => {
        savePushConfigToStorage(true);
    });

    btnSrvRefresh.addEventListener("click", loadServerStatus);

    btnSrvRoll.addEventListener("click", async () => {
        try {
            const r = await serverRequest("POST", "/api/roll", {});
            setMsg(r.message || "Đã đổi game cho toàn bộ tài khoản.", "ok");
            loadServerStatus();
        } catch (e) {
            setMsg(e.message, "err");
        }
    });

    function onLiteToggle() {
        const cfg = loadSettings();
        cfg.liteMode = optLite.checked;
        cfg.hideMembers = optMembers.checked;
        cfg.staticImages = optStatic.checked;
        saveSettings(cfg);
        applyLiteMode();
        freezeAnimatedMedia();
        setMsg("Đã áp dụng cấu hình giảm lag.", "ok");
    }

    optLite.addEventListener("change", onLiteToggle);
    optMembers.addEventListener("change", onLiteToggle);
    optStatic.addEventListener("change", onLiteToggle);

    document.addEventListener("keydown", e => {
        if (e.altKey && e.key.toLowerCase() === "t") {
            e.preventDefault();
            if (overlay.classList.contains("open")) closeModal();
            else openModal();
        } else if (e.key === "Escape" && overlay.classList.contains("open")) {
            closeModal();
        }
    });

    if (typeof GM_registerMenuCommand === "function") {
        GM_registerMenuCommand("Mở Voice Farm & Lite Manager", openModal);
    }
})();
