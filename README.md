# Discord Voice Farm & Multi-Account Manager

Công cụ Node.js siêu nhẹ (chỉ dùng duy nhất 1 thư viện `ws`) giúp treo đa tài khoản Discord trong kênh Voice 24/7, bật trạng thái LIVE giả lập, tự động cày giờ chơi game Windows (Game Time), kéo mắt xem Stream và quản lý tập trung qua **Web Dashboard**, **Tampermonkey** và **Sunbird Mobile**.

> **Lưu ý miễn trừ trách nhiệm (Disclaimer):** Tự động hóa tài khoản người dùng (self-bot) vi phạm Điều khoản Dịch vụ (ToS) của Discord. Dự án chỉ phục vụ mục đích học tập và thử nghiệm cá nhân — người dùng tự chịu trách nhiệm với tài khoản của mình.

---

## Tính năng nổi bật

- **Treo đa tài khoản Voice + LIVE 24/7:** Tự kết nối lại khi rớt mạng, phát hiện treo ngầm (Heartbeat ACK) và tự vào lại phòng nếu bị đẩy ra.
- **Hot-Reload không văng voice:** Thêm, sửa hoặc xóa tài khoản trong `accounts.json` hoặc qua Web Panel mà **không cần khởi động lại server** — các tài khoản cũ vẫn đứng nguyên trong voice và giữ nguyên LIVE.
- **Farm Game Time 24/7:** Tự tải kho game Windows hợp lệ từ Discord (`/applications/detectable`), hiển thị đang chơi 1–5 game cùng lúc, tự xoay vòng định kỳ và gửi nhịp `/science` kèm `analytics_token`.
- **Stream Watcher (+Mắt xem):** Chỉ định User ID của người đang phát LIVE để cả dàn tài khoản tự bay theo phòng và mở xem stream.
- **Tạm ngắt thông minh (`Pause / Resume`):** Ngắt tạm 1 tài khoản (có thể hẹn giờ tự quay lại) để bạn dùng tài khoản đó vào voice nói chuyện với bạn bè mà không bị bot giật ngược về phòng treo.
- **Cảnh báo Dead Chat (tùy chọn):** Tự động gửi tin nhắn đồng loạt nếu server im ắng trong một khoảng thời gian cài đặt (mặc định tắt).
- **Web Dashboard tích hợp sẵn:** Quản lý bằng điện thoại hoặc máy tính qua trình duyệt, có bảo vệ bằng mật khẩu, tìm kiếm tài khoản và xem nhật ký trực tiếp.
- **Hệ sinh thái mở rộng:**
  - `tampermonkey/discord-lite-manager.user.js`: Giảm lag Discord Web trên điện thoại (Lite Mode), đổi vô hạn tài khoản không làm chết token cũ và đẩy token 1 chạm sang server.
  - `sunbird/spaceify-commander.js`: Plugin cho Sunbird Mobile hỗ trợ điều khiển server từ xa ngay trong ô chat Discord (`/spaceify`) và farm Game Variety (`/badgefarm`).

---

## Yêu cầu hệ thống

- **Node.js** phiên bản `18.0.0` trở lên (khuyên dùng bản LTS mới nhất).
- Thư viện duy nhất: `ws`.

---

## Hướng dẫn cài đặt theo từng nền tảng

### 1. Hosting Pterodactyl / Spaceify (Khuyên dùng treo 24/7)

1. Tạo một server **Node.js** trên Spaceify hoặc bảng điều khiển Pterodactyl bất kỳ.
2. Vào mục **Files**, tải lên các file: `index.js`, `package.json`, và đổi tên `accounts.example.json` thành `accounts.json`.
3. Mở `accounts.json`:
   - Điền `port` trùng với **Primary Port** được cấp trong tab **Network** của hosting.
   - Đổi `web.password` thành mật khẩu riêng của bạn.
   - Điền `guildId`, `channelId` trong mục `defaults` và dán danh sách `token` vào mục `accounts`.
4. Vào mục **Startup**, đảm bảo tệp khởi chạy (`JS_FILE` / Main File) là `index.js`.
5. Bấm **Start**. Truy cập Web Dashboard tại `http://<HOSTNAME>:<PORT>`.

---

### 2. Windows (PC / Laptop)

1. Cài đặt [Node.js LTS](https://nodejs.org/).
2. Mở **Command Prompt** hoặc **PowerShell** và chạy:
   ```powershell
   git clone https://github.com/<ten-user>/<ten-repo>.git
   cd <ten-repo>
   npm install
   copy accounts.example.json accounts.json
   ```
3. Mở `accounts.json` bằng Notepad / VS Code để điền mật khẩu Web Panel, `guildId`, `channelId` và token.
4. Chạy công cụ:
   ```powershell
   npm start
   ```
5. Mở trình duyệt vào `http://localhost:25885`.

---

### 3. Linux / Ubuntu / Debian (VPS) & macOS

1. Cài đặt Node.js và Git (ví dụ trên Ubuntu/Debian):
   ```bash
   sudo apt update && sudo apt install -y git curl
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt install -y nodejs
   ```
2. Tải mã nguồn và cài thư viện:
   ```bash
   git clone https://github.com/<ten-user>/<ten-repo>.git
   cd <ten-repo>
   npm install
   cp accounts.example.json accounts.json
   nano accounts.json
   ```
3. Chạy thử:
   ```bash
   npm start
   ```
4. **Chạy ngầm 24/7 trên VPS với PM2 (khuyên dùng):**
   ```bash
   sudo npm install -g pm2
   pm2 start index.js --name discord-voice-farm
   pm2 save
   pm2 startup
   ```
   *(Nếu dùng tường lửa UFW và muốn mở Web Dashboard từ ngoài, chạy: `sudo ufw allow 25885/tcp`.)*

---

### 4. Android (Termux)

1. Cài đặt **Termux** (nên tải từ F-Droid hoặc GitHub chính chủ).
2. Mở Termux và chạy lần lượt:
   ```bash
   pkg update && pkg upgrade -y
   pkg install -y git nodejs
   git clone https://github.com/<ten-user>/<ten-repo>.git
   cd <ten-repo>
   npm install
   cp accounts.example.json accounts.json
   nano accounts.json
   ```
3. Giữ tiến trình không bị Android tắt màn hình rồi chạy:
   ```bash
   termux-wake-lock
   npm start
   ```
4. Mở trình duyệt điện thoại vào `http://127.0.0.1:25885`.

---

### 5. Trình duyệt Web (Tampermonkey — Mobile & PC)

Dùng để giảm lag Discord Web trên điện thoại, quản lý vô hạn tài khoản không chết token và đẩy token 1 chạm sang server.

1. Cài tiện ích **Tampermonkey** (trên Android có thể dùng trình duyệt hỗ trợ extension như Kiwi Browser / Firefox).
2. Mở Tampermonkey → **Create a new script** → dán toàn bộ nội dung file `tampermonkey/discord-lite-manager.user.js` → lưu lại.
3. Vào `https://discord.com`, bấm nút tròn **`SP`** (hoặc nhấn **`Alt + T`** trên PC):
   - Tab **Spaceify**: Nhập địa chỉ `http://<HOSTNAME>:<PORT>` và mật khẩu `web.password` → bấm **Lưu & Kết nối**.
   - Tab **Tài khoản**: Bấm **Lưu acc đang mở** → bấm **Acc mới (An toàn)** để đăng nhập thêm tài khoản khác mà không thu hồi token cũ → bấm **Đẩy acc này lên Spaceify**.
   - Tab **Giảm lag**: Bật chế độ Lite, ẩn cột thành viên và ép ảnh động thành ảnh tĩnh.

---

### 6. App Discord Android (Plugin Sunbird Mobile)

1. Nạp file `sunbird/spaceify-commander.js` vào danh sách plugin của Sunbird Mobile và bật lên.
2. Trong ô chat Discord bất kỳ, gõ lệnh kết nối tới server (chỉ hiển thị cục bộ):
   ```text
   /spaceify config http://<HOSTNAME>:<PORT> <mat_khau>
   ```
3. Các lệnh hỗ trợ:
   - `/spaceify status` — Xem trạng thái toàn bộ tài khoản đang treo.
   - `/spaceify push [TenAcc]` — Đẩy token tài khoản đang mở lên server treo.
   - `/spaceify pause <TenAcc> [SoPhut]` / `/spaceify resume [TenAcc]` — Tạm ngắt / quay lại treo.
   - `/spaceify watch <UserID|off>` — Kéo dàn tài khoản vào xem stream.
   - `/spaceify roll` — Đổi ngẫu nhiên game đang chơi.
   - `/badgefarm start [SoLuong]` — Quét Game Variety (bỏ trống số lượng = quét toàn bộ kho game).

---

## Danh sách lệnh trên Console

| Lệnh | Mô tả |
| :--- | :--- |
| `status` | Xem trạng thái tất cả tài khoản, Watcher và Dead Chat |
| `add <Ten> <Token> [GuildID] [ChannelID]` | Thêm tài khoản mới và chạy ngay không làm văng acc cũ |
| `settoken <Ten> <TokenMoi>` | Cập nhật token mới cho tài khoản có sẵn |
| `del <Ten>` | Xóa và ngắt kết nối tài khoản |
| `pause <Ten> [SoPhut]` | Tạm ngắt 1 tài khoản để dùng voice (bỏ trống phút = ngắt đến khi `resume`) |
| `resume [Ten]` | Cho tài khoản tạm ngắt quay lại treo |
| `watch <UserID\|off>` | Bật/tắt chế độ vào xem stream tăng mắt xem |
| `deadchat <on\|off\|test> [ChannelID]` | Bật/tắt hoặc test gửi đồng loạt Dead Chat |
| `check [Ten]` | Kiểm tra tình trạng token trực tiếp với Discord API |
| `roll [Ten]` | Đổi ngẫu nhiên bộ game Windows đang chơi |
| `rejoin [Ten]` | Gửi lệnh vào lại voice & bật LIVE |
| `reload` | Nạp lại file `accounts.json` thủ công |
| `start [Ten]` / `stop [Ten]` | Khởi động hoặc dừng tài khoản |

---

## Lưu ý bảo mật

- **Tuyệt đối không** đẩy file `accounts.json` chứa token thật lên GitHub công khai (đã được chặn sẵn trong `.gitignore`).
- Đổi ngay `web.password` mặc định trước khi chạy trên máy chủ có mở cổng công khai.
- Khi lấy token từ trình duyệt, **không bấm Đăng xuất (Log out)** vì Discord sẽ hủy token đó ngay lập tức; hãy dùng nút **Acc mới (An toàn)** của script Tampermonkey.

# Sever Discord: gg/9d5BREQQrB
