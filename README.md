<div align="center">

# Discord Voice Farm v2.1

**Công cụ Node.js siêu nhẹ giúp treo đa tài khoản Discord Voice 24/7, bật LIVE giả lập, cày Game Time, hỗ trợ Proxy riêng từng tài khoản và Web Dashboard Dark Slate đa nền tảng.**

**Tiếng Việt** · [English](README.en.md)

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

[Cài đặt nhanh](#cài-đặt-nhanh) · [Kiến trúc](#kiến-trúc-v21) · [Proxy](#cấu-hình-proxy-riêng-từng-tài-khoản) · [Công cụ mở rộng](#công-cụ-mở-rộng-độc-lập) · [Bảo mật](#bảo-mật) · [Discord](https://discord.gg/9d5BREQQrB)

</div>

---

> **Miễn trừ trách nhiệm (Disclaimer):** Tự động hóa tài khoản người dùng (self-bot) vi phạm Điều khoản Dịch vụ (ToS) của Discord. Dự án chỉ phục vụ mục đích học tập và nghiên cứu kỹ thuật cá nhân — người dùng tự chịu hoàn toàn trách nhiệm với tài khoản của mình.

---

## Điểm nổi bật trong v2.1

- **4 nền tảng tối ưu sẵn:** Windows PC, Android Termux, Linux Desktop / VPS và Spaceify / Pterodactyl — mỗi nền tảng có launcher riêng, auto-installer và hành vi mặc định hợp lý.
- **Tự mở trình duyệt & Wizard lần đầu:** Trên máy cá nhân (`127.0.0.1`), ứng dụng tự mở trình duyệt vào màn hình **Thiết lập lần đầu** để đặt mật khẩu và `Guild ID` / `Channel ID` mà không cần sửa tay JSON.
- **Proxy thuần Node.js (không cần thêm thư viện):** Hỗ trợ `http://`, `https://` CONNECT và `socks5://` (có hoặc không có `user:pass`) riêng biệt cho từng tài khoản, kèm nút **Test Proxy** ngay trên Web Panel.
- **Web Dashboard Dark Slate (mobile-first, offline):** Không tải CDN ngoài, sidebar bên trái trên PC (`>= 840px`), thanh điều hướng 5 nút phía dưới trên điện thoại (`< 840px`), chế độ xem **List / Grid / Gọn**, modal inline (không dùng `prompt()`/`confirm()`), lọc nhật ký và tải file `.txt`.
- **Tăng cường bảo mật:** Mã **`setupCode` 8 ký tự dùng 1 lần** khi bind công khai (`0.0.0.0`) với mật khẩu mặc định, so sánh mật khẩu hằng thời gian (`crypto.timingSafeEqual`), khóa brute-force theo IP (`8 lần sai → HTTP 429`), che toàn bộ token/mật khẩu/thông tin proxy trong API và log.
- **Lõi Gateway ổn định:** Giữ nguyên trạng thái pause/farm khi cập nhật token, lưu bền vững `farmClaimedIds` (`farm_state.json`), ngắt spam `/science` khi lỗi 401/403, giới hạn vòng lặp retry `op:18`, sửa lỗi Dead Chat tính sai guild/round, ghi file nguyên tử (atomic write + backup).
- **Addons tách rời độc lập:** `tools/tampermonkey/` và `tools/sunbird/` hoạt động tách biệt, không gán cứng domain hay cổng server cá nhân.

---

## Kiến trúc v2.1

```mermaid
flowchart TB
    subgraph Platforms["Platform Launchers (platforms/)"]
        SP["spaceify.js<br/>(index.js mặc định · 0.0.0.0)"]
        WIN["windows.js<br/>(127.0.0.1 · tự mở trình duyệt)"]
        LNX["linux.js<br/>(Desktop / VPS · headless · log rotation)"]
        TMX["termux.js<br/>(Android · wake-lock · low-RAM)"]
    end

    subgraph Core["Lõi Node.js (core/ · chỉ dùng ws)"]
        MGR["manager.js<br/>(FarmManager · CRUD · Hot-Reload · Setup Code)"]
        CLI["client.js<br/>(VoiceStreamClient · Gateway · Game Time)"]
        CFG["config.js &amp; game-catalog.js<br/>(Atomic write · Backup · farm_state.json)"]
        PRX["proxy.js &amp; discord-api.js<br/>(HTTP/HTTPS CONNECT · SOCKS5 · 429 Retry)"]
        WEB["web-server.js<br/>(REST API · Auth · Rate Limit · CORS)"]
        UI["dashboard.js<br/>(Dark Slate SPA · Offline)"]
    end

    subgraph Tools["Công cụ mở rộng độc lập (tools/)"]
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

### Cấu trúc thư mục

```text
Discord-Voice-Farm---anyne/
├── index.js                  # Entrypoint mặc định cho Spaceify / Pterodactyl
├── package.json              # Node >= 18.0.0, duy nhất dependency "ws"
├── accounts.example.json     # Cấu hình mẫu (hỗ trợ trường "proxy" tùy chọn)
├── core/                     # Lõi xử lý (constants, utils, proxy, discord-api, config,
│                             # game-catalog, client, manager, web-server, dashboard)
├── platforms/                # Launcher & auto-installer cho 4 nền tảng
│   ├── launch-helper.js
│   ├── spaceify.js / spaceify-note.md
│   ├── windows.js / start-windows.bat
│   ├── linux.js / setup-linux.sh
│   └── termux.js / start-termux.sh
├── tools/
│   ├── tampermonkey/         # Script trình duyệt độc lập (PC & Android)
│   └── sunbird/              # Plugin Sunbird Mobile độc lập
└── tests/                    # Bộ kiểm thử tự động (node:test)
```

---

## Cài đặt nhanh

> **Yêu cầu:** **Node.js `>= 18.0.0`** (các script auto-installer có thể tự cài giúp bạn). Thư viện duy nhất là **`ws`**.

```bash
git clone https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne.git
cd Discord-Voice-Farm---anyne
```

| Nền tảng | Lệnh chạy nhanh | Bind mặc định | Hành vi đặc trưng |
| :--- | :--- | :--- | :--- |
| **Windows (PC)** | `platforms\start-windows.bat` | `127.0.0.1:25885` | Tự cài Node >= 18 (`winget`) + `ws`, tự mở trình duyệt |
| **Android (Termux)** | `./platforms/start-termux.sh` | `127.0.0.1:25885` | Tự cài `nodejs-lts`, wake-lock, `termux-open-url`, hỗ trợ low-RAM |
| **Linux / VPS** | `./platforms/setup-linux.sh` | `127.0.0.1:25885` | `apt`/`dnf`/`pacman`, chọn Desktop / PM2 / systemd / UFW |
| **Spaceify / Pterodactyl** | `npm start` (`index.js`) | `0.0.0.0:$SERVER_PORT` | Log thuần không ANSI, console Pterodactyl, mã `setupCode` |

---

## Hướng dẫn chi tiết từng nền tảng

### 1. Windows (PC / Laptop)

**Tự động (khuyên dùng):** Nhấp đúp `platforms\start-windows.bat` hoặc chạy:
```powershell
platforms\start-windows.bat
```
Script tự kiểm tra Node.js `>= 18` (đề xuất cài qua `winget` kèm link tải thủ công nếu thiếu), chạy `npm install --no-audit --no-fund`, khởi động `platforms\windows.js` và tạm dừng cửa sổ khi có lỗi.

**Thủ công:**
```powershell
npm install --no-audit --no-fund
npm run windows
# Tùy chọn nâng cao:
node platforms/windows.js --no-open --port=3000 --host=127.0.0.1
```

---

### 2. Android (Termux)

Tải **Termux** từ F-Droid hoặc GitHub chính chủ, sau đó chạy:
```bash
pkg update -y && pkg install -y git
git clone https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne.git
cd Discord-Voice-Farm---anyne
chmod +x platforms/start-termux.sh
./platforms/start-termux.sh
```
- Tự cài `nodejs-lts` (fallback `nodejs`) nếu chưa có.
- Gợi ý cài thêm `termux-api` để tự bật `termux-wake-lock` (tránh Android tắt tiến trình) và tự mở trình duyệt bằng `termux-open-url`.
- Hiển thị menu gọn 1–7 tối ưu màn hình dọc.

**Chế độ tiết kiệm RAM (tắt Web Panel sau khi đã cấu hình xong):**
```bash
WEB_DISABLED=1 npm run termux
# hoặc:
node platforms/termux.js --no-web --no-open
```

---

### 3. Linux Desktop & VPS

**Auto-installer (hỗ trợ `apt` / `dnf` / `pacman`, PM2, systemd, tùy chọn UFW):**
```bash
chmod +x platforms/setup-linux.sh
./platforms/setup-linux.sh
```
Script cho phép chọn:
1. Chạy ngay chế độ **Desktop** (tự gọi `xdg-open` nếu có `DISPLAY` / `WAYLAND_DISPLAY`).
2. Cài chạy nền 24/7 bằng **PM2** (tự lưu cấu hình `pm2 save`).
3. Tạo **systemd service** tự khởi động cùng hệ thống.

Nếu bạn chọn bind `0.0.0.0`, script sẽ hỏi riêng trước khi thêm rule `ufw allow <port>/tcp`.

**Chạy thủ công với các cờ CLI:**
```bash
npm install --no-audit --no-fund
npm run linux
# Hoặc chạy headless trên VPS:
node platforms/linux.js --headless --host=127.0.0.1 --port=25885 --log-file=./voice-farm.log
```
| Cờ CLI | Tác dụng |
| :--- | :--- |
| `--headless` | Tắt tự mở trình duyệt và menu tương tác (phù hợp VPS/PM2/systemd) |
| `--no-open` | Không mở trình duyệt `xdg-open` |
| `--host=<ip>` | Ghi đè địa chỉ bind (mặc định `127.0.0.1`) |
| `--port=<port>` | Ghi đè cổng Web Panel (mặc định `25885`) |
| `--log-file=<path>` | Ghi nhật ký ra file có tự xoay vòng (log rotation khi >= 5MB) |
| `--no-web` | Tắt Web Panel |

**Truy cập VPS an toàn qua SSH Tunnel** (không cần mở cổng ra Internet):
```bash
ssh -L 25885:127.0.0.1:25885 user@<ip-vps>
```
Sau đó mở `http://127.0.0.1:25885` trên trình duyệt máy cá nhân.

---

### 4. Spaceify / Pterodactyl Hosting

- Entrypoint mặc định `index.js` tự chuyển tiếp sang `platforms/spaceify.js`, giữ tương thích hoàn toàn với cấu hình Startup cũ.
- Tự đọc biến môi trường `SERVER_PORT` / `PORT` do hosting cấp, bind `0.0.0.0`, xuất log thuần không ANSI, hỗ trợ đầy đủ lệnh console Pterodactyl.
- Xem hướng dẫn chi tiết từng bước và luồng mã `setupCode` tại [platforms/spaceify-note.md](platforms/spaceify-note.md).

---

## Thiết lập lần đầu (First-Run Setup Wizard)

Khi mật khẩu Web vẫn là mặc định:
- **Trên localhost (`127.0.0.1`):** Mở Web Panel → đặt mật khẩu mới (`>= 6` ký tự) và tùy chọn `Guild ID` / `Channel ID` mặc định.
- **Trên host công khai (`0.0.0.0`):** Mọi API thay đổi cấu hình đều bị khóa (`HTTP 403`) cho tới khi bạn nhập thêm mã **`setupCode` 8 ký tự** được sinh ngẫu nhiên và in trên console server khi khởi động.

---

## Cấu hình Proxy riêng từng tài khoản

Thêm trường `"proxy"` trong `accounts.json` hoặc nhập trực tiếp trong modal **Thêm / Sửa tài khoản** trên Web Dashboard (hỗ trợ cả xác thực):

| Giao thức | Không mật khẩu | Có xác thực |
| :--- | :--- | :--- |
| HTTP CONNECT | `http://host:port` | `http://user:pass@host:port` |
| HTTPS CONNECT | `https://host:port` | `https://user:pass@host:port` |
| SOCKS5 | `socks5://host:port` | `socks5://user:pass@host:port` |

- Bỏ trống `""` để kết nối trực tiếp; khi proxy sai định dạng, hệ thống từ chối thay vì âm thầm kết nối không qua proxy.
- Khi sửa tài khoản trên Web, **để trống ô Token** sẽ giữ nguyên token cũ; bấm **Test Proxy** để kiểm tra độ trễ/lỗi trước khi lưu.
- Thông tin `user:pass` trong proxy luôn được che khỏi API trạng thái và nhật ký.

---

## Công cụ mở rộng (độc lập)

Hai công cụ phụ trợ nằm tách biệt trong thư mục `tools/` và không chứa bất kỳ domain server cá nhân nào:

| Công cụ | Mô tả | Hướng dẫn |
| :--- | :--- | :--- |
| **Tampermonkey** (`v2.1.0`) | Chế độ Lite giảm lag Discord Web (PC & Android), đổi nhiều tài khoản an toàn không hủy token cũ, đẩy tài khoản + proxy sang Web Panel | [tools/tampermonkey/README.md](tools/tampermonkey/README.md) |
| **Sunbird Mobile** (`v2.1.0`) | Plugin điều khiển server ngay trong ô chat Discord bằng `/farm` (có alias `/spaceify`) và quét Game Variety với `/badgefarm` | [tools/sunbird/README.md](tools/sunbird/README.md) |

---

## Lệnh NPM, Console & Kiểm thử

```bash
npm start          # Spaceify / Pterodactyl (index.js)
npm run spaceify   # Chạy trực tiếp adapter Spaceify
npm run windows    # Chạy adapter Windows
npm run linux      # Chạy adapter Linux / VPS
npm run termux     # Chạy adapter Android Termux
npm test           # Chạy toàn bộ test suite (node --test tests/*.test.cjs)
```

Bộ kiểm thử (`tests/`) sử dụng `node:test` thuần của Node.js, bao phủ:
- Tiện ích bảo mật, parse/validate proxy, atomic config write & khôi phục backup.
- Giữ trạng thái khi đổi token, ngắt `/science` khi lỗi 401/403, giới hạn retry `op:18`, Dead Chat strict guild.
- Proxy tunneling thực tế cục bộ (`HTTP CONNECT` & `SOCKS5`, có/không auth).
- Web API auth, `setupCode`, brute-force lockout `429`, CRUD tài khoản và kiểm tra không rò rỉ secret.
- Kiểm tra tĩnh & VM sandbox cho Tampermonkey và Sunbird.

Trên terminal tương tác (Windows / Linux Desktop / Termux), ứng dụng cung cấp menu số gọn `1–7`: xem trạng thái, mở lại trình duyệt, reload config, đổi game, resume hết, check token, thoát an toàn. Trên console Spaceify/Pterodactyl hỗ trợ đầy đủ lệnh chữ: `status`, `add`, `del`, `pause`, `resume`, `watch`, `deadchat`, `check`, `roll`, `rejoin`, `reload`, `start`, `stop`.

---

## Bảo mật

- **Không bao giờ** commit hoặc chia sẻ `accounts.json`, `accounts.bak.json`, `farm_state.json`, `.env` hay file `.log` (đã được chặn sẵn trong `.gitignore`).
- **Không bấm Đăng xuất (Log out)** trên Discord Web khi quản lý nhiều tài khoản — Discord sẽ thu hồi token đó ngay lập tức.
- Trên VPS/hosting công khai, **luôn đổi mật khẩu mặc định** qua bước First-Run Setup (`setupCode`). Nếu không cần truy cập trực tiếp từ Internet, giữ bind `127.0.0.1` và kết nối qua SSH tunnel.
- Khi nâng cấp phiên bản, giữ lại `accounts.json` và `farm_state.json` để không mất cấu hình và tiến trình cày game.

---

## Cộng đồng & Hỗ trợ

- Báo lỗi / góp ý tính năng: [GitHub Issues](https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/issues)
- Cộng đồng Discord: [discord.gg/9d5BREQQrB](https://discord.gg/9d5BREQQrB)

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
  <sub>Hoạt động kho mã nguồn: <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/commits/main">Commits</a> · <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/releases">Releases</a> · <a href="https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne/pulse">Pulse</a></sub>
</div>
