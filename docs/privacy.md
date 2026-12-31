# What Turnboard keeps, and where

[Tiếng Việt](#tiếng-việt)

Everything stays on your Mac, in `~/.turnboard/`, a folder only your user account can open. Turnboard has no account and no telemetry, and it sends nothing over the network.

**What it keeps for each session**

- The session's id, its name, its folder, its state, and when that state began.
- The name of the tool it waits for, such as `Bash`. Never the command itself.
- Up to the last 500 characters of Claude's last message, so a ticket can show what it asks. That text can contain whatever Claude wrote there, code included.

**What it never keeps**

- What you type.
- Commands, file contents and tool output.
- Claude's messages before the last one.

**For how long**

- A session you have not dealt with stays until you do.
- 30 days after you have dealt with it, it is deleted.
- Runs of `claude -p` from scripts are kept without any text, and deleted a day after they end.
- The small event files in `~/.turnboard/spool/` are deleted as soon as they are read, within about a second. While Turnboard is stopped they wait there. A file Turnboard cannot make sense of moves to `spool/bad/`, which holds at most 100.

**Who can read it**

- The page is served on `127.0.0.1` only, and needs a secret token stored in `~/.turnboard/token`.
- Programs you run under your own account can read the folder, just as they can read Claude Code's own history.

To delete everything: `turnboard uninstall`, and answer `y` when it asks about the saved list.

## Tiếng Việt

Mọi thứ nằm trên máy bạn, trong `~/.turnboard/`, thư mục mà chỉ tài khoản của bạn mở được. Turnboard không cần tài khoản, không thu thập số liệu và không gửi gì qua mạng.

**Lưu gì cho mỗi phiên**

- Mã phiên, tên, thư mục, trạng thái và lúc bắt đầu trạng thái đó.
- Tên công cụ phiên đang chờ, ví dụ `Bash`. Không bao giờ lưu chính câu lệnh.
- Tối đa 500 ký tự cuối trong tin nhắn cuối của Claude, để phiếu cho biết Claude hỏi gì. Đoạn này có thể chứa bất cứ gì Claude viết ở đó, kể cả code.

**Không bao giờ lưu**

- Những gì bạn gõ.
- Câu lệnh, nội dung file và kết quả của công cụ.
- Các tin nhắn trước đó của Claude.

**Lưu bao lâu**

- Phiên bạn chưa xử lý thì giữ cho tới khi bạn xử lý.
- Sau khi xử lý 30 ngày thì xóa.
- Lệnh `claude -p` chạy từ script được ghi lại mà không kèm nội dung, và xóa sau khi kết thúc một ngày.
- File sự kiện nhỏ trong `~/.turnboard/spool/` bị xóa ngay khi đọc xong, trong khoảng một giây. Lúc Turnboard dừng, chúng nằm chờ ở đó. File Turnboard không hiểu được chuyển vào `spool/bad/`, tối đa 100 file.

**Ai đọc được**

- Trang web chỉ mở ở `127.0.0.1` và cần mã bí mật trong `~/.turnboard/token`.
- Chương trình chạy dưới tài khoản của bạn đọc được thư mục này, giống như chúng đọc được lịch sử của chính Claude Code.

Muốn xóa hết: chạy `turnboard uninstall` và trả lời `y` khi được hỏi về danh sách đã lưu.
