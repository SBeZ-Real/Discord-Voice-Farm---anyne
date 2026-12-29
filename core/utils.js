"use strict";

const crypto = require("crypto");
const { ALLOWED_STATUSES } = require("./constants");
const { parseProxyUrl, validateProxyUrl, maskProxyUrl } = require("./proxy");

const SETUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function extractSnowflake(raw) {
    const s = String(raw || "").trim();
    if (!s || s.includes("ID_KENH") || s.includes("ID_SERVER")) return "";
    const matches = s.match(/\d{17,22}/g);
    return matches && matches.length > 0 ? matches[matches.length - 1] : "";
}

function cleanToken(raw) {
    let t = String(raw || "").trim();
    t = t.replace(/^["'`]+|["'`]+$/g, "").trim();
    t = t.replace(/^(Bearer|Bot)\s+/i, "").trim();
    t = t.replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
    return t;
}

function maskToken(token) {
    if (!token) return "(rỗng)";
    const t = String(token);
    if (t.length <= 12) return `${t.slice(0, 2)}*** (${t.length})`;
    return `${t.slice(0, 6)}...${t.slice(-4)}`;
}

function isTokenFormatValid(token) {
    if (!token || typeof token !== "string") return false;
    if (token.includes("DAN_TOKEN")) return false;
    if (token.startsWith("mfa.") && token.length >= 20) return true;
    const parts = token.split(".");
    return parts.length === 3 && parts.every(p => p.length > 0);
}

function generateNonce() {
    const ts = BigInt(Date.now() - 1420070400000);
    const rnd = BigInt(Math.floor(Math.random() * 4194304));
    return ((ts << 22n) | rnd).toString();
}

function sanitizeMentions(text) {
    return String(text || "")
        .replace(/@everyone/gi, "@\u200beveryone")
        .replace(/@here/gi, "@\u200bhere")
        .replace(/<@&(\d+)>/g, "@role");
}

function safeCompare(a, b) {
    if (typeof a !== "string" || typeof b !== "string") return false;
    const ha = crypto.createHash("sha256").update(a, "utf8").digest();
    const hb = crypto.createHash("sha256").update(b, "utf8").digest();
    return crypto.timingSafeEqual(ha, hb);
}

function generateSetupCode(length = 8) {
    const bytes = crypto.randomBytes(length);
    let out = "";
    for (let i = 0; i < length; i++) {
        out += SETUP_CODE_ALPHABET[bytes[i] % SETUP_CODE_ALPHABET.length];
    }
    return out;
}

function isLocalAddress(addr) {
    if (!addr) return false;
    const s = String(addr).trim().toLowerCase();
    return s === "127.0.0.1"
        || s === "::1"
        || s === "::ffff:127.0.0.1"
        || s === "localhost";
}

function isPublicBindHost(host) {
    const s = String(host || "").trim().toLowerCase();
    if (!s) return false;
    if (s === "0.0.0.0" || s === "::" || s === "[::]") return true;
    return !isLocalAddress(s);
}

function normalizeStatus(status) {
    const s = String(status || "online").trim().toLowerCase();
    return ALLOWED_STATUSES.includes(s) ? s : "online";
}

function normalizeAccountKey(name) {
    return String(name || "").trim().toLowerCase();
}

function formatTime(date = new Date()) {
    return date.toTimeString().slice(0, 8);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
    extractSnowflake,
    cleanToken,
    maskToken,
    isTokenFormatValid,
    generateNonce,
    sanitizeMentions,
    safeCompare,
    generateSetupCode,
    isLocalAddress,
    isPublicBindHost,
    normalizeStatus,
    normalizeAccountKey,
    formatTime,
    sleep,
    parseProxyUrl,
    validateProxyUrl,
    maskProxyUrl,
};
