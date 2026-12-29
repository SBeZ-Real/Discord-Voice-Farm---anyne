# Voice Farm Commander + BadgeFarmer (Sunbird Mobile v2.1.0)

Plugin độc lập cho **Sunbird / Phoenix Mobile** dùng để:
- Điều khiển server **Discord Voice Farm v2.1** từ xa ngay trong ứng dụng qua lệnh `/farm` (có alias `/spaceify` tương thích ngược).
- Farm huy hiệu **Game Variety** thông qua lệnh `/badgefarm` với cơ chế tự dừng khi gặp lỗi liên tiếp (không lặp vô hạn).

## Cài đặt

1. Host file [`server-commander.js`](./server-commander.js) lên GitHub Gist, repo cá nhân, hoặc nạp cục bộ theo cách Sunbird của bạn hỗ trợ.
2. Trong Sunbird → **Plugins** → thêm plugin từ file/URL đó và bật lên.
3. Kết nối tới server Voice Farm của bạn (plugin **không** gắn sẵn địa chỉ server nào):
   ```text
   /farm config http://<host>:<port> <mat_khau>
   ```
   > Mẹo: Nếu nhập `<ip>:<port>` hoặc `<domain>:<port>` thiếu `http://`, plugin tự động chuẩn hóa thành `http://...`. Sau khi đã lưu URL hợp lệ, lần sau có thể đổi mật khẩu nhanh bằng `/farm config <mat_khau_moi>`.

## Danh sách lệnh

### Điều khiển Server (`/farm` hoặc `/spaceify`)

| Lệnh | Công dụng |
| --- | --- |
| `/farm config <url> <mat_khau>` | Lưu URL + mật khẩu `web.password` và kiểm tra kết nối `/api/status` |
| `/farm status` | Xem danh sách tài khoản, trạng thái Voice / LIVE / Tạm ngắt / Lỗi |
| `/farm push [TenAcc] [GuildID] [ChannelID] [Proxy]` | Đẩy tài khoản hiện tại lên server (tuỳ chọn `farm_game_time`) |
| `/farm pause <TenAcc> [SoPhut]` | Tạm ngắt tài khoản (`0` = đến khi bật lại) |
| `/farm resume [TenAcc]` | Cho 1 tài khoản (hoặc tất cả) quay lại treo |
| `/farm rejoin [TenAcc]` | Yêu cầu tài khoản vào lại kênh voice |
| `/farm check [TenAcc]` | Kiểm tra tình trạng token / kết nối trên server |
| `/farm watch <UserID\|off>` | Bật/tắt chế độ xem stream theo người dùng |
| `/farm roll` | Đổi game cho toàn bộ tài khoản |

### Farm Game Variety (`/badgefarm`)

| Lệnh | Công dụng |
| --- | --- |
| `/badgefarm start [amount]` | Bắt đầu farm `amount` game (bỏ trống = toàn bộ kho) |
| `/badgefarm stop` | Dừng ngay lập tức |
| `/badgefarm status` | Xem tiến độ đã claim và lỗi gần nhất (nếu có) |
| `/badgefarm reset` | Xóa tiến độ lưu cục bộ |

## Lưu ý bảo mật & độ ổn định

- Plugin không gửi request nếu chưa cấu hình URL và mật khẩu hợp lệ.
- Khi `/science` trả lỗi HTTP 400/500 hoặc lỗi mạng liên tiếp **5 lần**, `VarietyFarmer` sẽ tự dừng và hiện thông báo thay vì lặp vô hạn. Gặp lỗi `401/403` dừng ngay; gặp `429` tự nghỉ theo `Retry-After`.
- Không gắn biến toàn cục lên `globalThis`.
- **Cảnh báo:** tự động hóa tài khoản Discord có thể vi phạm Điều khoản dịch vụ. Chỉ sử dụng trên tài khoản bạn tự chịu trách nhiệm.
