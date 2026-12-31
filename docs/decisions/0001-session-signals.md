# 0001: Tín hiệu từ phiên Claude Code

- Ngày: 2026-12-31. Claude Code 2.1.358, Claude Desktop trên macOS 27.3.
- Trạng thái: đã chốt cho bước 1. Những gì chưa thử nằm ở cuối trang.

## Kết quả

| Câu hỏi của spec | Kết quả | Bằng chứng |
|---|---|---|
| 1. Hook của plugin có chạy trong phiên Desktop? | **Có** | 126 sự kiện của một phiên Desktop, từ `SessionStart` tới `Stop` |
| 2. Biết lúc chờ và hết chờ? | **Có**. Cho phép và trả lời thì biết ngay nhờ hook; từ chối và Esc thì chỉ biết qua `claude agents` | `PermissionRequest` tới ngay khi ô hỏi hiện, `PostToolUse` khi xong (10 lần quyền, 11 lần câu hỏi) |
| 3. `claude agents --json` có thấy phiên Desktop? | **Có**, kèm tên và trạng thái `busy`, `waiting`, `idle` | Khớp với hook, trễ tối đa khoảng 2 giây do chu kỳ đo |
| 4. Mở đúng phiên từ bên ngoài? | **Có** | `claude://claude.ai/epitaxy/<mã phiên Desktop>` mở đúng phiên, không tạo bản sao |

## Điều cần biết khi viết code

- `PermissionRequest` không có `tool_use_id`, chỉ có `tool_name`.
- `AskUserQuestion` phát `PreToolUse` rồi `PermissionRequest` cùng tên. Cả hai là "đang hỏi", không phải "cần cấp quyền".
- `Notification` loại `permission_prompt` tới sau khoảng 6 giây, chỉ là lặp lại. Không cần dùng.
- Bấm Esc khi lệnh đang chạy không phát sự kiện nào trong số các sự kiện máy ghi đã đăng ký (xem mục bổ sung). `claude agents` chuyển sang `idle` (2 trên 2 lần).
- Từ chối quyền (1 lần) và Esc khi đang có ô xin quyền (1 lần) cũng vậy: không có sự kiện, chuyển từ `waiting` sang `idle`. Bản ghi phiên của hai trường hợp giống hệt nhau, nên không phân biệt được. Phiên dừng lại chờ người dùng gõ tiếp.
- Hai lệnh gọi trong cùng một lượt, cùng cần quyền: Desktop hỏi lần lượt. `PreToolUse` và `PermissionRequest` của lệnh sau chỉ tới khi lệnh trước xong (1 lần).
- Tắt Desktop phát `SessionEnd` (`reason: other`). Mở lại phát `SessionStart` với `source: resume`, cùng `session_id`, không có `Stop` nào mới (1 lần).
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

## Bổ sung sau khi đánh giá độc lập

Theo tài liệu chính thức, và đã thử mỗi loại một lần trên phiên terminal thật (2.1.358): bảng đổi trong khoảng 1 đến 2 giây.

- `StopFailure` tới **thay cho** `Stop` khi lượt kết thúc vì lỗi API, như hết hạn mức hoặc máy chủ quá tải. Bảng hiện "Bị ngắt".
- `Interrupt` (từ 2.1.335) tới khi bấm Esc hoặc từ chối quyền, với `source: user`. Phiên rời bảng. Nguồn khác thì hiện "Bị ngắt".
- Vì Esc đã có tín hiệu riêng, phiên tự dưng `idle` hai lần liền được hiện là "Xong, chưa xem", không còn bị coi là đã xem.
- `PermissionRequest` không có mã lệnh gọi, nên ô xin quyền chỉ hết khi đúng công cụ của đúng agent đó chạy xong, hoặc khi `claude agents` nói khác hai lần liền.

## Claude Desktop tự làm được gì

Phiên kết thúc bằng câu hỏi viết bằng chữ được Desktop đánh dấu "cần trả lời", và dấu này **vẫn còn sau khi phiên được mở ra xem**, và cả sau khi tắt rồi mở lại Desktop. Spec từng giả định Desktop không phân biệt được trường hợp này; giả định đó sai.

## Chưa thử

- Phiên theo lịch: chưa biết `CLAUDE_CODE_SESSION_ATTENDED` là `0` hay `1`. Nếu là `0`, bản đầu sẽ ẩn cả phiên theo lịch đang cần quyền.
- Tắt Desktop khi đang có ô xin quyền (mới thử với câu hỏi bằng chữ).
- Hai công cụ thật sự chạy cùng lúc trong khi một cái chờ quyền. Code vẫn xử lý trường hợp này.
- `StopFailure` và `Interrupt` trong phiên Desktop (mới thử ở terminal).
- `claude --desktop --resume`, là cách mở dự phòng.
- Số lần thử ít hơn kế hoạch ở vài tình huống; con số thật ghi ở từng dòng trên.
