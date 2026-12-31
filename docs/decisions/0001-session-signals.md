# 0001: Tín hiệu từ phiên Claude Code

- Ngày: 2026-12-31. Claude Code 2.1.358, Claude Desktop trên macOS 27.3.
- Trạng thái: **nháp**, còn thiếu các tình huống ở cuối trang.

## Kết quả

| Câu hỏi của spec | Kết quả | Bằng chứng |
|---|---|---|
| 1. Hook của plugin có chạy trong phiên Desktop? | **Có** | 126 sự kiện của một phiên Desktop, từ `SessionStart` tới `Stop` |
| 2. Biết lúc chờ và hết chờ? | **Có**, với cho phép và trả lời. Từ chối: chưa thử | `PermissionRequest` tới ngay khi ô hỏi hiện, `PostToolUse` khi xong (10 lần quyền, 11 lần câu hỏi) |
| 3. `claude agents --json` có thấy phiên Desktop? | **Có**, kèm tên và trạng thái `busy`, `waiting`, `idle` | Khớp với hook, trễ tối đa khoảng 2 giây do chu kỳ đo |
| 4. Mở đúng phiên từ bên ngoài? | **Có** | `claude://claude.ai/epitaxy/<mã phiên Desktop>` mở đúng phiên, không tạo bản sao |

## Điều cần biết khi viết code

- `PermissionRequest` không có `tool_use_id`, chỉ có `tool_name`.
- `AskUserQuestion` phát `PreToolUse` rồi `PermissionRequest` cùng tên. Cả hai là "đang hỏi", không phải "cần cấp quyền".
- `Notification` loại `permission_prompt` tới sau khoảng 6 giây, chỉ là lặp lại. Không cần dùng.
- Bấm Esc khi lệnh đang chạy **không phát sự kiện nào**. `claude agents` chuyển sang `idle` (2 trên 2 lần).
- `Stop` có `background_tasks`. Còn việc nền thì phiên chưa thật sự xong.
- Agent con chạy nền xong thì có `UserPromptSubmit` với nội dung bắt đầu bằng `<task-notification>`. Đó không phải người dùng trả lời, và `Stop` sau đó có thể đè mất câu hỏi trước.
- Sự kiện của agent con dùng chung `session_id` với phiên chính và có thêm `agent_id`.
- Loại phiên không nằm trong payload mà ở biến môi trường của hook:
  - `CLAUDE_CODE_SESSION_ATTENDED`: `1` là phiên có người dùng, `0` là chạy ngầm. Đây là dấu phân biệt đúng.
  - `CLAUDE_CODE_ENTRYPOINT`: lệnh chạy ngầm mở từ một phiên Desktop vẫn mang giá trị `claude-desktop`, nên không dùng để lọc.
  - `CLAUDE_CODE_HOST_SESSION_ID`: mã phiên Desktop, dùng để mở phiên.
- `claude agents` ghi cả lệnh chạy ngầm là `interactive`, nên phải lọc bằng dấu ở trên.
- Các biến môi trường và link `claude://` này không thấy trong tài liệu chính thức; phải có phương án dự phòng.
- Hook bản rút gọn, payload 1 MB: p95 từ 29 đến 98 ms qua ba lần đo; lần cao nhất trùng lúc máy đang bận.

## Claude Desktop tự làm được gì

Phiên kết thúc bằng câu hỏi viết bằng chữ được Desktop đánh dấu "cần trả lời", và dấu này **vẫn còn sau khi phiên được mở ra xem**. Spec từng giả định Desktop không phân biệt được trường hợp này; giả định đó sai.

## Còn thiếu

- Từ chối quyền, và Esc khi đang có ô hỏi.
- Hai công cụ thật sự chạy cùng lúc: cả ba lần thử, hai lệnh đọc đều xong trước khi ô hỏi hiện.
- Tắt và mở lại Desktop khi phiên đang chờ. Phiên theo lịch.
