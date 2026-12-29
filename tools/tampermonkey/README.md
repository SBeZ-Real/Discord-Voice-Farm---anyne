# Discord Mobile Lite & Voice Farm Manager (Tampermonkey v2.1.0)

Userscript độc lập giúp:
- **Giảm lag Discord Web** trên điện thoại và PC (tắt animation/blur/Nitro, ẩn cột thành viên, ép avatar/banner động về ảnh tĩnh).
- **Quản lý và chuyển đổi nhiều tài khoản** an toàn (nút **Acc mới (An toàn)** xóa localStorage sạch để đăng nhập tài khoản mới mà không làm hỏng token cũ).
- **Đồng bộ & điều khiển từ xa** server Discord Voice Farm v2.1 qua API (`X-Auth-Token`).

## Cài đặt

1. Cài tiện ích **Tampermonkey**:
   - PC: Chrome / Edge / Firefox / Brave.
   - Android: **Kiwi Browser**, **Lemur Browser**, hoặc **Firefox Nightly** (hỗ trợ extension).
2. Mở Dashboard Tampermonkey → chọn **Create a new script** (hoặc kéo thả file `discord-lite-manager.user.js`).
3. Dán toàn bộ nội dung file [`discord-lite-manager.user.js`](./discord-lite-manager.user.js) và nhấn **Lưu (Ctrl + S)**.
4. Mở `https://discord.com/app` — bạn sẽ thấy nút nổi **VF** (kéo thả được).

## Cách sử dụng

- **Mở giao diện:** chạm nút **VF**, nhấn **Alt + T** (PC), hoặc chọn menu Tampermonkey → *Mở Voice Farm & Lite Manager*.
- **Đóng giao diện:** nhấn **Esc**, bấm nút **×**, hoặc chạm ra ngoài khung.
- **Tab Tài khoản:**
  - **Lưu acc đang mở:** lưu token hiện tại vào bộ nhớ cục bộ của Tampermonkey.
  - **Acc mới (An toàn):** xóa cache cục bộ và mở `/login` để đăng nhập acc khác mà không vô hiệu hóa token cũ.
  - **Đẩy acc hiện tại / Đẩy:** gửi tài khoản tới `POST /api/account/upsert` kèm cấu hình `guildId`, `channelId`, `proxy`, `farmGameTime` từ tab **Server**.
  - **Copy JSON:** copy snippet sẵn sàng dán vào `accounts.json`.
  - Xóa tài khoản có bước xác nhận ngay trong dòng (không dùng popup trình duyệt).
- **Tab Server:**
  - Nhập **URL server** (bỏ trống mặc định, không gắn sẵn domain nào). Nếu bạn nhập dạng `127.0.0.1:<port>` hoặc `domain.tld:<port>` thiếu `http://`, script sẽ tự chuẩn hóa sang `http://...`.
  - Nhập mật khẩu `web.password` đã thiết lập ở Wizard lần đầu của server.
  - Cấu hình tuỳ chọn khi đẩy acc: **Guild ID**, **Channel ID**, **Proxy** (`http://`, `https://`, `socks5://`), và công tắc **farmGameTime** (mặc định tắt để tránh bật nhầm).
  - Theo dõi trạng thái tài khoản, **Tạm ngắt** (nhập số phút ngay trong thẻ, `0` = đến khi bật lại), **Quay lại**, **Vào lại**, **Xóa**, hoặc **Đổi game**.
- **Tab Giảm lag:** bật/tắt Lite Mode, ẩn cột thành viên, và ép ảnh tĩnh.

## Quyền & Bảo mật

- `@connect localhost`, `@connect 127.0.0.1`, `@connect *` để kết nối tới server bạn tự cấu hình. Tampermonkey có thể hỏi xác nhận quyền kết nối lần đầu — chỉ chấp nhận đúng địa chỉ server của bạn.
- Không gửi bất kỳ request nào nếu URL server hoặc mật khẩu đang trống.
- Token chỉ lưu cục bộ trong `GM_setValue` trên trình duyệt của bạn và không hiển thị đầy đủ trên giao diện.
- **Cảnh báo:** tự động hóa tài khoản người dùng (self-bot) có thể vi phạm Điều khoản dịch vụ của Discord. Chỉ dùng trên tài khoản bạn tự chịu trách nhiệm.
