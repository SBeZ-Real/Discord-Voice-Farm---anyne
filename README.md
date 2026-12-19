# Discord-Voice-Farm---anyne

Mình chạy phần server trên Spaceify. Lúc chỉ có điện thoại trong tay, thứ mình muốn xem nhất là acc nào còn ở voice, acc nào đang live và acc nào đã dừng. Đó là lý do mình viết phần xem trạng thái ngay trong Sunbird Mobile.

[Đọc cấu hình mẫu](./config.example.json) · [Kiểm tra trên máy](#kiểm-tra-trên-máy) · [Góp code](#góp-code)

> **Repo hiện có gì?** Có cấu hình mẫu, [6 ca kiểm thử ngoại tuyến](./status.test.cjs) và tài liệu về cách client đọc trạng thái. Server và plugin Sunbird chưa được phát hành ở đây. Clone về là có thể kiểm tra JSON, nhưng chưa thể chạy dịch vụ voice.

## Thử ngay trên máy có Node.js

Tải và giải nén repo, mở terminal trong thư mục vừa giải nén rồi chạy

```sh
node status.test.cjs
```

Bạn sẽ thấy sáu dòng trạng thái. Nếu kết quả khác dự kiến, bài test dừng ở dòng đầu tiên bị sai. Hai hàm `statusLine` và `activityLabel` được tách từ server, bỏ phần in token khi lỗi. Không cần cài thư viện, đăng nhập hay kết nối Discord.

## Khi panel báo CHỜ nhưng console báo OFF

Console kiểm tra thêm cờ `stopped`. Panel web và Sunbird có thể báo chờ khi cùng tài khoản đó đã dừng. Trên web, chấm xanh chỉ cho biết lần đọc trạng thái gần nhất thành công. Panel cập nhật mỗi 3,5 giây và giữ tối đa 120 dòng nhật ký.

## Nhìn một dòng trạng thái trên Sunbird

Ví dụ minh họa với dữ liệu giả

```text
Acc1 (@demo): Voice+LIVE | Minecraft
Acc2 (?): PAUSE | —
```

Tên đầu dòng là tên đặt trong cấu hình. Dấu `?` xuất hiện khi server chưa trả về username. Client đọc danh sách `accounts` từ `GET /api/status` và chọn trạng thái theo thứ tự dưới đây. Gặp điều kiện đúng đầu tiên thì dừng.

| Điều kiện | Hiển thị |
| --- | --- |
| `paused` | PAUSE |
| `authFailed` | LỖI TOKEN |
| `inVoice` và `streaming` | Voice+LIVE |
| Chỉ còn `inVoice` đúng | Voice |
| Các trường hợp còn lại | Chờ |

Ví dụ, nếu một acc vừa tạm dừng vừa lỗi xác thực, bạn sẽ thấy **PAUSE**. Khi gỡ lỗi, nhớ kiểm tra cả hai trường.

## Đọc cấu hình Spaceify

Trong bản server mình dùng, `accounts.json` nằm cạnh file chạy. Nếu thiếu, server tạo file với danh sách tài khoản trống. `config.example.json` trên GitHub chỉ là mẫu tham khảo.

- **Đổi cổng mà vẫn thấy cổng cũ?** Server ưu tiên `SERVER_PORT`, sau đó là `PORT`, rồi `web.port`, cuối cùng mới dùng `25885`. Kiểm tra biến môi trường trên host trước.
- **Reload hay khởi động lại?** Server kiểm tra file mỗi 2 giây. Reload đọc lại cấu hình nhưng chỉ lúc khởi động server mới mở cổng web. Đổi cổng hoặc bật/tắt web cần khởi động lại.
- **File nào cần giữ riêng?** Khi lưu, server có thể chép cấu hình cũ vào `accounts.bak.json`. Cả file này và `accounts.json` đều có thể chứa mật khẩu và token. Đừng đính kèm chúng khi báo lỗi.
- **JSON lỗi lúc khởi động?** Bản server hiện tại vẫn có thể mở web bằng mật khẩu mẫu. Dừng tiến trình và kiểm tra JSON trước khi cho phép truy cập từ bên ngoài.


| Nhóm | Điểm dễ bỏ sót |
| --- | --- |
| `web` | Web đang bật. Cổng `25885` thuộc cấu hình của mình. Đối chiếu với cổng được cấp trên host của bạn. |
| `defaults` | Mic và âm thanh đều tắt. Camera tắt nhưng `stream` và `farmGameTime` đang bật. |
| `accounts` | Năm dòng là dữ liệu minh họa. `status` ở đây là online, idle hoặc dnd, khác với trạng thái voice ở trên. |
| `watch` | Đang tắt dù `follow` là true. |
| `autoReact` | Nhận danh sách `channelIds`. `maxAccounts` nằm riêng trong nhóm này. |
| `mimic` và `deadChat` | Mỗi nhóm dùng một `channelId`. Kiểm tra đơn vị thời gian ở cuối tên trường, nhất là `Ms` và `Minutes`. |

Cả bốn nhóm watch, autoReact, mimic và deadChat đều tắt trong mẫu. Giữ ID Discord trong dấu ngoặc kép để tránh làm tròn số khi JavaScript đọc JSON.

> [!WARNING]
> Mẫu chứa mật khẩu công khai. Đừng mở web ra Internet với mật khẩu này. Bản plugin thử nghiệm có chức năng chuyển token cá nhân tới server qua HTTP nên mình chưa đưa lên repo. Không nhập token cá nhân vào bản mẫu hoặc gửi token trong issue. [Discord cấm tự động hóa tài khoản cá nhân](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots) và có thể khóa tài khoản.

## Kiểm tra trên máy

Tải **Code → Download ZIP**, giải nén rồi mở terminal trong thư mục có `config.example.json`. Nếu đã cài Git, bạn cũng có thể dùng

```sh
git clone https://github.com/SBeZ-Real/Discord-Voice-Farm---anyne.git
cd Discord-Voice-Farm---anyne
```

Chạy lệnh phù hợp để kiểm tra cú pháp mà không in nội dung cấu hình ra màn hình.

| Nền tảng | Cách kiểm tra |
| --- | --- |
| Windows PowerShell | `$null = ConvertFrom-Json -InputObject (Get-Content -Raw ./config.example.json) -ErrorAction Stop` |
| macOS, Linux, VPS có Python 3 | `python3 -m json.tool config.example.json > /dev/null` |
| Android / Termux | Cài bằng `pkg install python`, sau đó chạy `python -m json.tool config.example.json > /dev/null` |
| iPhone, iPad | Mở file mẫu trên GitHub bằng Safari. Nếu có máy chủ riêng, dùng ứng dụng SSH để chạy lệnh Linux trên máy chủ. |
| Spaceify hoặc máy có Node.js | Nếu có shell, chạy lệnh Node bên dưới trong thư mục chứa file mẫu. Nếu panel chỉ có console của ứng dụng, kiểm tra trên máy trước khi tải lên. |

```sh
node -e "JSON.parse(require('fs').readFileSync('config.example.json','utf8')); console.log('JSON OK')"
```

Các lệnh này chỉ kiểm tra cú pháp. Chúng chưa kiểm tra cổng, kết nối Discord hay khả năng chạy nền. Lệnh khởi động trên Spaceify còn phụ thuộc vào mã server.

## Góp code

Ba trường hợp đã có trong bài test console để bạn đối chiếu khi sửa giao diện

- `paused` và `authFailed` cùng đúng → **PAUSE**.
- `streaming` đúng nhưng `inVoice` sai, không có lỗi hay tạm dừng → **Chờ voice**.
- Thiếu `username` → hiện **?**, vẫn giữ tên cấu hình.

Nếu bạn muốn làm phần kết nối Discord, hãy dùng tài khoản bot chính thức và [tài liệu Discord](https://discord.com/developers/docs/intro). Giữ thông tin xác thực ở server.

Khi báo lỗi, cho mình biết bạn dùng hệ điều hành nào, đã làm gì, mong đợi gì và thực tế thấy gì. Nếu gửi ảnh panel, nhớ che URL riêng, mật khẩu và token. Khi mở PR, ghi lại cách bạn đã thử để người khác có thể kiểm tra lại.
