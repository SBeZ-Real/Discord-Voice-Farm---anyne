# Hướng dẫn chạy trên Spaceify / Pterodactyl (v2.1)

Spaceify và các hosting Pterodactyl dùng file khởi chạy mặc định `index.js`, trong bản v2.1 file này tự chuyển tiếp sang `platforms/spaceify.js` nên **không cần đổi cấu hình Startup cũ**.

## 1. Tải file lên server

1. Tạo hoặc mở server **Node.js (>= 18)** trên Spaceify / Pterodactyl.
2. Vào tab **Files**, tải lên các thư mục/file sau (không tải `node_modules/` nếu panel tự cài):
   - `index.js`
   - `package.json`
   - `core/`
   - `platforms/`
3. Nếu chưa có `accounts.json`, có thể để server tự tạo khi chạy lần đầu, hoặc đổi tên `accounts.example.json` thành `accounts.json`.
4. Kiểm tra tab **Startup**: `JS_FILE` / Main File giữ là `index.js` (hoặc đổi thành `platforms/spaceify.js` đều được).
5. Bấm **Start**.

> **Lưu ý Port:** `platforms/spaceify.js` tự đọc biến môi trường `SERVER_PORT` (hoặc `PORT`) do hosting cấp, rồi mới fallback về `web.port` trong `accounts.json` và cuối cùng là `25885`. Host luôn bind `0.0.0.0` (trừ khi bạn ghi đè `WEB_HOST`).

## 2. Thiết lập mật khẩu lần đầu (One-time `setupCode`)

Vì hosting mở cổng công khai (`0.0.0.0`), bản v2.1 chặn toàn bộ thao tác thay đổi cấu hình nếu mật khẩu Web vẫn là mặc định:

1. Sau khi bấm **Start**, nhìn vào **Console** của Spaceify / Pterodactyl sẽ thấy một mã **`setupCode` 8 ký tự** (sinh ngẫu nhiên mỗi lần khởi động khi chưa đổi mật khẩu).
2. Mở trình duyệt tới `http://<HOSTNAME>:<PORT>` (địa chỉ lấy trong tab **Network** của hosting).
3. Trong màn hình **Thiết lập lần đầu**, nhập:
   - Mã `setupCode` vừa thấy trên Console
   - Mật khẩu Web mới (tối thiểu 6 ký tự)
   - (Tùy chọn) `Guild ID` và `Voice Channel ID` mặc định
4. Lưu xong, các thay đổi bị khóa sẽ được mở và đăng nhập bằng mật khẩu mới của bạn.

## 3. Lệnh console Pterodactyl hỗ trợ

Gõ trực tiếp trong ô lệnh của Console (không cần ANSI màu):

- `status` — Xem trạng thái tài khoản, Watcher và Dead Chat
- `add <Ten> <Token> [GuildID] [ChannelID]` — Thêm hoặc cập nhật token
- `del <Ten>` — Xóa tài khoản
- `pause <Ten> [SoPhut]` / `resume [Ten]` — Tạm ngắt / quay lại treo
- `watch <UserID|off>` — Bật/tắt Stream Watcher
- `deadchat on [ChannelID]` / `deadchat off` / `deadchat test` — Quản lý Dead Chat
- `check [Ten]` — Kiểm tra token với Discord API
- `roll [Ten]` — Đổi ngẫu nhiên game đang chơi
- `rejoin [Ten]` — Vào lại kênh voice
- `reload` — Nạp lại `accounts.json`
- `start [Ten]` / `stop [Ten]` — Bật / dừng tài khoản

## 4. Cập nhật phiên bản mới

Khi nâng cấp mã nguồn, **không ghi đè** các file dữ liệu cá nhân:
- `accounts.json`
- `accounts.bak.json`
- `farm_state.json`
- `games_cache.json`
