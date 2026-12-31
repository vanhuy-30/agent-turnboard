# Turnboard

[English](README.md)

**Biết ngay phiên Claude Code nào đang chờ bạn.** Mỗi phiên là một đầu bếp trong quán ăn nhỏ, còn bạn là chủ quán.

![Ba đầu bếp chờ ở quầy, hai người đang nấu. Phiếu bên trái ghi từng người cần gì.](docs/images/board-vi.png)

| Trong quán | Phiên |
| --- | --- |
| Đang nấu ở bếp | đang chạy |
| Giơ biển `?` | hỏi bạn |
| Giơ biển `!` | cần bạn cấp quyền |
| Bưng ra tô phở | đã xong, bạn chưa xem |
| Gục bên bếp bốc khói | bị ngắt giữa chừng |

Phiếu bên trái luôn ghi lại đúng những điều đó bằng chữ, nên bạn không cần đoán từ cảnh 3D. Mở phiếu để tới phiên đó.

## Cài đặt

Cần macOS 15 trở lên, Node 22.13 trở lên và Claude Code 2.1.335 trở lên.

```bash
npm install -g https://github.com/vanhuy-30/agent-turnboard/releases/download/v0.1.0/turnboard-0.1.0.tgz
```

```bash
turnboard install
```

```bash
turnboard open
```

`install` thêm một plugin nhỏ vào Claude Code cho tài khoản của bạn và chạy một dịch vụ nền. Lệnh này không đổi gì trong các repo của bạn. Phiên đang mở sẵn chỉ báo cho Turnboard sau khi bạn mở lại phiên đó.

## Các lệnh

| Lệnh | |
| --- | --- |
| `turnboard open` | Mở quán trong trình duyệt |
| `turnboard status` | Cho biết Turnboard có đang chạy không và bao nhiêu phiên chờ |
| `turnboard start`, `turnboard stop` | Chạy hoặc dừng. Các phiên của bạn không bị ảnh hưởng |
| `turnboard doctor` | Kiểm tra từng phần và chỉ cách sửa |
| `turnboard uninstall` | Gỡ Turnboard. Hỏi trước khi xóa danh sách đã lưu |

Muốn cập nhật, cài file mới bằng npm rồi chạy lại `turnboard install`. Đổi sang phiên bản Node khác thì cũng chạy lại lệnh này.

Trang web và các lệnh có tiếng Anh và tiếng Việt. Lệnh theo ngôn ngữ của macOS, hoặc thêm `--lang en`, `--lang vi`.

## Quyền riêng tư

Mọi thứ nằm trên máy bạn. Turnboard lưu tối đa 500 ký tự cuối trong tin nhắn cuối của Claude ở mỗi phiên, và xóa sau khi bạn xử lý phiên đó 30 ngày. Turnboard không bao giờ lưu những gì bạn gõ, câu lệnh hay kết quả của công cụ. [Chi tiết](docs/privacy.md#tiếng-việt)

## Nên biết

- Turnboard chỉ thấy phiên trên máy này, không thấy phiên trên cloud. Lệnh `claude -p` chạy từ script không hiện trên bảng, phiên theo lịch cũng có thể không hiện.
- Turnboard đoán Claude có đang hỏi hay không từ phần cuối tin nhắn, nên thỉnh thoảng một câu hỏi được hiện là đã xong. Phiên đó vẫn nằm trong danh sách chờ bạn.

## Phát triển

```bash
pnpm install
```

```bash
pnpm test
```

`pnpm e2e` chạy trang web với dịch vụ thật trong Google Chrome. `pnpm pack:release` tạo file cài ở trên trong `release/`, còn `pnpm test:release` cài thử file đó vào một thư mục tạm. Bản thiết kế nằm ở [docs/superpowers/specs](docs/superpowers/specs/2026-12-31-turnboard-design.md).

[MIT](LICENSE)
