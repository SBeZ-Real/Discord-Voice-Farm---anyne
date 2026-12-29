<div align="center">

# Discord Voice Farm v2.1

**A lightweight Node.js tool (single dependency: `ws`) for keeping multiple Discord accounts in voice 24/7 with simulated LIVE status, Game Time farming, per-account proxies, and a cross-platform Dark Slate Web Dashboard.**

[Tiếng Việt](README.md) · **English**

<p>
  <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/stargazers">
    <img src="https://img.shields.io/github/stars/SBeZ-Real/Discord-Voice-Farm---anyne?style=flat-square&color=5865f2" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/network/members">
    <img src="https://img.shields.io/github/forks/SBeZ-Real/Discord-Voice-Farm---anyne?style=flat-square&color=3b82f6" alt="GitHub Forks" />
  </a>
  <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/issues">
    <img src="https://img.shields.io/github/issues/SBeZ-Real/Discord-Voice-Farm---anyne?style=flat-square&color=f0b232" alt="GitHub Issues" />
  </a>
  <img src="https://img.shields.io/badge/version-2.1.0-23a559?style=flat-square" alt="Version 2.1.0" />
  <img src="https://img.shields.io/badge/node-%3E%3D18.0.0-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js >= 18" />
  <img src="https://img.shields.io/badge/dependencies-1%20(ws)-00a8fc?style=flat-square" alt="1 Dependency: ws" />
  <a href="https://discord.gg/9d5BREQQrB">
    <img src="https://img.shields.io/badge/Discord-gg%2F9d5BREQQrB-5865f2?style=flat-square&logo=discord&logoColor=white" alt="Discord Community" />
  </a>
</p>

[Quick Start](#quick-start) · [Architecture](#architecture-v21) · [Proxy Guide](#per-account-proxy-support) · [Addons](#standalone-addons) · [Security](#security) · [Discord](https://discord.gg/9d5BREQQrB)

</div>

---

> **Disclaimer:** Automating user accounts (self-botting) violates Discord's Terms of Service. This project is provided strictly for educational and personal research purposes — you assume full responsibility for your own accounts.

---

## Highlights in v2.1

- **4 tailored platforms:** Windows PC, Android Termux, Linux Desktop / VPS, and Spaceify / Pterodactyl — each with a dedicated launcher, auto-installer, and sensible security defaults.
- **Auto-open browser wizard:** On personal machines (`127.0.0.1`), the app automatically opens your browser into a **First-Run Setup Wizard** to set a password and optional default `Guild ID` / `Channel ID` without hand-editing JSON.
- **Pure-Node per-account proxies (zero extra deps):** Native `http://`, `https://` CONNECT, and `socks5://` tunneling (with optional `user:pass` auth) configured per account, complete with an inline **Test Proxy** button in the dashboard.
- **Dark Slate Web Dashboard (mobile-first, offline):** Zero external CDN requests, desktop sidebar (`>= 840px`), 5-button mobile bottom bar (`< 840px`), **List / Grid / Compact** view switcher, inline modals (no browser `prompt()`/`confirm()`), dynamic log tag filtering, and `.txt` log export.
- **Hardened security:** One-time 8-character **`setupCode`** required when binding publicly (`0.0.0.0`) with the default password, constant-time password checks (`crypto.timingSafeEqual`), per-IP brute-force lockout (`8 failed attempts → HTTP 429`), and strict redaction of tokens, passwords, and proxy credentials in API responses and logs.
- **Battle-tested Gateway core:** Preserves pause/farm state across token updates, persists `farmClaimedIds` (`farm_state.json`), halts `/science` spam on 401/403, caps `op:18` retries on repeated `STREAM_DELETE`, enforces strict guild eligibility in Dead Chat, and performs atomic config writes with backup recovery.
- **Decoupled standalone addons:** `tools/tampermonkey/` and `tools/sunbird/` live separately with zero hardcoded personal domains or server ports.

---

## Architecture v2.1

```mermaid
flowchart TB
    subgraph Platforms["Platform Launchers (platforms/)"]
        SP["spaceify.js<br/>(default index.js · 0.0.0.0)"]
        WIN["windows.js<br/>(127.0.0.1 · auto-open browser)"]
        LNX["linux.js<br/>(Desktop / VPS · headless · log rotation)"]
        TMX["termux.js<br/>(Android · wake-lock · low-RAM)"]
    end

    subgraph Core["Node.js Core (core/ · ws only)"]
        MGR["manager.js<br/>(FarmManager · CRUD · Hot-Reload · Setup Code)"]
        CLI["client.js<br/>(VoiceStreamClient · Gateway · Game Time)"]
        CFG["config.js &amp; game-catalog.js<br/>(Atomic write · Backup · farm_state.json)"]
        PRX["proxy.js &amp; discord-api.js<br/>(HTTP/HTTPS CONNECT · SOCKS5 · 429 Retry)"]
        WEB["web-server.js<br/>(REST API · Auth · Rate Limit · CORS)"]
        UI["dashboard.js<br/>(Dark Slate SPA · Offline)"]
    end

    subgraph Tools["Standalone Addons (tools/)"]
        TM["Tampermonkey Script<br/>(discord-lite-manager.user.js)"]
        SB["Sunbird Mobile Plugin<br/>(server-commander.js)"]
    end

    SP --> MGR
    WIN --> MGR
    LNX --> MGR
    TMX --> MGR
    MGR --> CLI
    MGR --> CFG
    MGR --> WEB
    CLI --> PRX
    WEB --> UI
    TM -. "HTTP API (X-Auth-Token)" .-> WEB
    SB -. "HTTP API (/farm, /spaceify)" .-> WEB
```

### Directory Layout

```text
Discord-Voice-Farm---anyne/
├── index.js                  # Default entrypoint for Spaceify / Pterodactyl
├── package.json              # Node >= 18.0.0, single dependency "ws"
├── accounts.example.json     # Example config (includes optional "proxy" field)
├── core/                     # Core runtime (constants, utils, proxy, discord-api, config,
│                             # game-catalog, client, manager, web-server, dashboard)
├── platforms/                # Launchers & auto-installers for 4 platforms
│   ├── launch-helper.js
│   ├── spaceify.js / spaceify-note.md
│   ├── windows.js / start-windows.bat
│   ├── linux.js / setup-linux.sh
│   └── termux.js / start-termux.sh
├── tools/
│   ├── tampermonkey/         # Standalone browser userscript (PC & Android)
│   └── sunbird/              # Standalone Sunbird Mobile plugin
└── tests/                    # Automated test suite (node:test)
```

---

## Quick Start

> **Requirements:** **Node.js `>= 18.0.0`** (auto-installers can set it up for you). Only runtime dependency: **`ws`**.

```bash
git clone https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne.git
cd Discord-Voice-Farm---anyne
```

| Platform | Quick Launch | Default Bind | Highlights |
| :--- | :--- | :--- | :--- |
| **Windows (PC)** | `platforms\start-windows.bat` | `127.0.0.1:25885` | Auto-installs Node >= 18 (`winget`) + `ws`, auto-opens browser |
| **Android (Termux)** | `./platforms/start-termux.sh` | `127.0.0.1:25885` | Auto-installs `nodejs-lts`, wake-lock, `termux-open-url`, low-RAM mode |
| **Linux / VPS** | `./platforms/setup-linux.sh` | `127.0.0.1:25885` | `apt`/`dnf`/`pacman`, Desktop / PM2 / systemd / optional UFW |
| **Spaceify / Pterodactyl** | `npm start` (`index.js`) | `0.0.0.0:$SERVER_PORT` | Plain no-ANSI logs, Pterodactyl console, one-time `setupCode` |

---

## Platform Guides

### 1. Windows (PC / Laptop)

**Automated (recommended):** Double-click `platforms\start-windows.bat` or run:
```powershell
platforms\start-windows.bat
```
Checks for Node.js `>= 18` (offers `winget` install with a manual download fallback), runs `npm install --no-audit --no-fund`, launches `platforms\windows.js`, and pauses on error so the window never flash-closes.

**Manual:**
```powershell
npm install --no-audit --no-fund
npm run windows
# Optional flags:
node platforms/windows.js --no-open --port=3000 --host=127.0.0.1
```

---

### 2. Android (Termux)

Install **Termux** from F-Droid or GitHub, then run:
```bash
pkg update -y && pkg install -y git
git clone https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne.git
cd Discord-Voice-Farm---anyne
chmod +x platforms/start-termux.sh
./platforms/start-termux.sh
```
- Installs `nodejs-lts` (with `nodejs` fallback) if missing.
- Offers optional `termux-api` installation to enable `termux-wake-lock` (prevents Android from killing the process) and `termux-open-url` (opens the phone browser automatically).
- Renders a compact portrait numbered menu (`1–7`).

**Low-RAM mode (disable Web Panel after initial setup):**
```bash
WEB_DISABLED=1 npm run termux
# or:
node platforms/termux.js --no-web --no-open
```

---

### 3. Linux Desktop & VPS

**Auto-installer (detects `apt` / `dnf` / `pacman`, offers PM2, systemd, and optional UFW):**
```bash
chmod +x platforms/setup-linux.sh
./platforms/setup-linux.sh
```
Choose one of 3 modes:
1. Run immediately in **Desktop** mode (auto-launches `xdg-open` when `DISPLAY` or `WAYLAND_DISPLAY` is detected).
2. Install and run 24/7 with **PM2** (includes `pm2 save`).
3. Create and enable a **systemd service** for automatic boot startup.

UFW port rules are only added if you explicitly opt in to binding `0.0.0.0`.

**Manual run & CLI flags:**
```bash
npm install --no-audit --no-fund
npm run linux
# Headless VPS example:
node platforms/linux.js --headless --host=127.0.0.1 --port=25885 --log-file=./voice-farm.log
```
| Flag | Purpose |
| :--- | :--- |
| `--headless` | Disables browser auto-open and interactive stdin (for VPS/PM2/systemd) |
| `--no-open` | Skips `xdg-open` |
| `--host=<ip>` | Overrides bind address (default `127.0.0.1`) |
| `--port=<port>` | Overrides Web Panel port (default `25885`) |
| `--log-file=<path>` | Writes logs to file with built-in rotation (>= 5MB) |
| `--no-web` | Disables Web Panel |

**Recommended secure VPS access via SSH Tunnel** (no open firewall port required):
```bash
ssh -L 25885:127.0.0.1:25885 user@<vps-ip>
```
Then open `http://127.0.0.1:25885` in your local browser.

---

### 4. Spaceify / Pterodactyl Hosting

- The default `index.js` entrypoint delegates to `platforms/spaceify.js`, keeping existing hosting startup configurations intact.
- Automatically reads `SERVER_PORT` / `PORT`, binds `0.0.0.0`, outputs plain no-ANSI logs, and accepts Pterodactyl console commands cleanly over piped stdin.
- See the detailed setup and `setupCode` walkthrough (Vietnamese) in [platforms/spaceify-note.md](platforms/spaceify-note.md).

---

## First-Run Web Setup Wizard

When the Web Panel password is still the default placeholder:
- **On localhost (`127.0.0.1`):** Open the Web Panel to set a new password (`>= 6` chars) and optional default `Guild ID` / `Channel ID`.
- **On a public host (`0.0.0.0`):** All mutating API routes return `HTTP 403` until setup completes with the random 8-character **`setupCode`** printed to the server console on startup.

---

## Per-Account Proxy Support

Specify an optional `"proxy"` field in `accounts.json` or inside the **Add / Edit Account** modal on the Web Dashboard:

| Protocol | Without Auth | With Auth |
| :--- | :--- | :--- |
| HTTP CONNECT | `http://host:port` | `http://user:pass@host:port` |
| HTTPS CONNECT | `https://host:port` | `https://user:pass@host:port` |
| SOCKS5 | `socks5://host:port` | `socks5://user:pass@host:port` |

- Leave empty (`""`) for a direct connection; malformed proxy URLs are rejected rather than silently bypassed.
- When editing an account in the Web UI, leaving the **Token** field blank keeps the existing token intact. Use **Test Proxy** to verify latency and connectivity before saving.
- Proxy credentials (`user:pass`) are always masked in status responses and logs.

---

## Standalone Addons

Companion scripts are isolated inside `tools/` with zero hardcoded personal server domains:

| Addon | Description | Documentation |
| :--- | :--- | :--- |
| **Tampermonkey** (`v2.1.0`) | Lite Mode to reduce Discord Web lag (PC & Android), safe multi-account switching without invalidating tokens, one-tap push to your server | [tools/tampermonkey/README.md](tools/tampermonkey/README.md) |
| **Sunbird Mobile** (`v2.1.0`) | Discord Android plugin to control your server from chat via `/farm` (with `/spaceify` alias) and farm Game Variety via `/badgefarm` | [tools/sunbird/README.md](tools/sunbird/README.md) |

---

## NPM Scripts, Console & Testing

```bash
npm start          # Spaceify / Pterodactyl (index.js)
npm run spaceify   # Run Spaceify adapter directly
npm run windows    # Run Windows adapter
npm run linux      # Run Linux / VPS adapter
npm run termux     # Run Android Termux adapter
npm test           # Run full test suite (node --test tests/*.test.cjs)
```

The automated test suite (`tests/`) uses Node's built-in `node:test` runner and verifies:
- Security utilities, proxy URL validation, atomic config writes, and backup recovery.
- Client state preservation across token swaps, 401/403 `/science` halt, `op:18` retry caps, and strict Dead Chat guild eligibility.
- End-to-end local proxy tunneling (`HTTP CONNECT` and `SOCKS5`, with and without auth).
- Web API setup wizard, `setupCode` enforcement, `timingSafeEqual` auth, `429` lockout, CRUD + proxy updates, and zero secret leaks.
- Static and VM sandbox validation for both Tampermonkey and Sunbird addons.

Interactive terminals (Windows / Linux Desktop / Termux) display a compact `1–7` quick menu (status, reopen browser, reload config, roll games, resume all, check tokens, exit). Spaceify / Pterodactyl consoles accept full text commands: `status`, `add`, `del`, `pause`, `resume`, `watch`, `deadchat`, `check`, `roll`, `rejoin`, `reload`, `start`, `stop`.

---

## Security

- **Never** commit or share `accounts.json`, `accounts.bak.json`, `farm_state.json`, `.env`, or `*.log` files (ignored by default in `.gitignore`).
- **Do not click Log out** in Discord Web when capturing tokens for multiple accounts — Discord immediately revokes that token.
- On public VPS or hosting nodes, **change the default password immediately** via the First-Run Setup Wizard (`setupCode`). Prefer binding `127.0.0.1` + SSH tunneling when public access is unnecessary.
- Preserve `accounts.json` and `farm_state.json` when upgrading to retain your accounts and game-time progress.

---

## Community & Support

- Bug reports & feature requests: [GitHub Issues](https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/issues)
- Discord Community: [discord.gg/9d5BREQQrB](https://discord.gg/9d5BREQQrB)

---

## Star History

<a href="https://star-history.com/#SBeZ-Real/Discord-Voice-Farm---anyne&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=SBeZ-Real/Discord-Voice-Farm---anyne&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=SBeZ-Real/Discord-Voice-Farm---anyne&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=SBeZ-Real/Discord-Voice-Farm---anyne&type=Date" />
  </picture>
</a>

<div align="center">
  <sub>Repository activity: <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/commits/main">Commits</a> · <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/releases">Releases</a> · <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/pulse">Pulse</a></sub>
</div>
