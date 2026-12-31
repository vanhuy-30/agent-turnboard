# Turnboard bước 0 và 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một trang chạy trên máy, hiện như một quán ăn 3D, luôn cho biết phiên Claude Code nào đang chờ người dùng và chờ điều gì.

**Architecture:** Hook của plugin chỉ ghi sự kiện đã rút gọn vào `~/.turnboard/spool/`. Daemon đọc thư mục đó, đối chiếu với `claude agents --json`, áp luật thuần trong `core`, lưu SQLite và phục vụ trang web ở `127.0.0.1`.

**Tech Stack:** TypeScript, Node ≥ 22.13, pnpm workspace, `node:sqlite`, `node:http`, React + Vite, three.js, Vitest, Playwright, esbuild. Hook: `sh` + `/usr/bin/jq`.

**Spec:** [2026-12-31-turnboard-design.md](../specs/2026-12-31-turnboard-design.md)

**Khác spec một điểm:** spec tả hook gửi tới daemon và chỉ ghi file khi daemon tắt. Kế hoạch này cho hook **luôn ghi file**. Kết quả như nhau, nhưng chỉ có một đường đi, hook không cần biết token, và daemon tắt thì phiên không bị ảnh hưởng gì.

## Global Constraints

- macOS 15 trở lên (có sẵn `/usr/bin/jq`). Node ≥ 22.13. Không thêm thư viện cần biên dịch.
- Mọi dữ liệu và cấu hình nằm ở `~/.turnboard/` (thư mục 0700, file 0600). Không ghi gì vào repo của người dùng. Không telemetry.
- Repo công khai: test, ảnh, ví dụ chỉ dùng dữ liệu bịa. Không có tên công ty, tên việc, đường dẫn thật.
- Hook: xong trong 1 giây, luôn thoát mã 0, không in gì ra stdout.
- Đoạn trích: tối đa 500 ký tự cuối của tin nhắn cuối; xóa 30 ngày sau khi phiên được xử lý; phiên còn chờ thì giữ.
- "Xong, chưa xem" quá 7 ngày gom vào "Việc cũ". Đối chiếu phiên mỗi 15 giây.
- Daemon chỉ nghe `127.0.0.1`, cổng mặc định 4747, cần token, kiểm tra `Host` và `Origin`.
- Màu vàng chỉ có nghĩa "đến lượt bạn". Trạng thái luôn có chữ. WCAG AA. Tôn trọng giảm chuyển động.
- Mọi chữ hiện cho người dùng có đủ `en` và `vi`.
- Mọi lệnh gọi `claude` nằm trong `packages/daemon/src/claude.ts`.
- Commit trên nhánh `feat/step-1-waiting-list`. Push, PR, phát hành: chỉ khi chủ dự án nói.

## Review Focus

1. **Bấm Esc giữa chừng:** không có sự kiện `Stop`, nên phiên có thể kẹt ở "Đang chạy" mãi. Mong đợi: tự rời nhóm đang chạy. (Task 3)
2. **Nhiều công cụ chạy song song:** một cái xong trong khi cái khác chờ cấp quyền. Mong đợi: vẫn hiện "Cần cấp quyền". (Task 3)
3. **Tin nhắn có `?` không phải câu hỏi**, như link `?id=1` hoặc trong code. Mong đợi: "Xong, chưa xem". (Task 2)
4. **Dịch vụ tự chạy không tìm thấy `claude` hoặc `node`** vì PATH của launchd rất ngắn, hoặc nvm đổi phiên bản. Mong đợi: vẫn chạy, hoặc `doctor` chỉ đúng chỗ. (Task 11)
5. **Tên và nội dung phiên chứa HTML, emoji, dấu tổ hợp.** Mong đợi: hiện đúng chữ, không chạy mã. (Task 10)

## Cấu trúc file

```
packages/core/src/     types.ts  message.ts  session.ts  board.ts  i18n/{index.ts,en.json,vi.json}
packages/daemon/src/   paths.ts  payload.ts  spool.ts  store.ts  claude.ts  engine.ts  http.ts  main.ts
packages/web/src/      api.ts  App.tsx  tickets/  kitchen/{pickChefs,room,stove,chef,world}.ts  style.css
packages/cli/src/      index.ts  install.ts  launchd.ts  doctor.ts
plugin/                .claude-plugin/plugin.json  hooks/hooks.json  hooks/record.sh
experiments/           recorder/      (bỏ đi được, không đóng gói)
docs/decisions/        0001-session-signals.md
```

---

## Bước 0

### Task 1: Thử tín hiệu từ phiên Desktop

**Files:**
- Create: `experiments/recorder/` (plugin ghi nguyên sự kiện), `docs/decisions/0001-session-signals.md`

**Interfaces:**
- Produces: bảng kết quả câu 1 đến 4 của spec, và danh sách trường thật của từng sự kiện. Task 3 và 5 dùng danh sách này.

- [x] **Step 1: Tạo nhánh** `feat/step-1-waiting-list`, commit spec và kế hoạch này.

- [x] **Step 2: Viết plugin ghi sự kiện.** Đăng ký mọi sự kiện: `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `Notification`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `SubagentStop`, `SessionEnd`. Ghi nguyên JSON vào thư mục nháp ngoài repo. Chỉ ghi khi `cwd` nằm trong một thư mục thử đã định, để không thu dữ liệu của phiên khác.

- [x] **Step 3: DỪNG, hỏi chủ dự án** trước khi cài plugin này vào Claude Code. Nêu rõ: nó ghi gì, ở đâu, gỡ bằng lệnh nào.

- [x] **Step 4: Chạy các tình huống trong Claude Desktop**, ở một repo thử trống. Chủ dự án tự bấm duyệt hoặc từ chối quyền; agent không bấm thay.

| # | Tình huống | Số lần |
|---|---|---|
| a | Cấp quyền: duyệt, rồi từ chối | 5 mỗi loại |
| b | Chọn đáp án (AskUserQuestion): trả lời, rồi bỏ qua | 5 mỗi loại |
| c | Trả lời xong, có và không có câu hỏi ở cuối | 5 mỗi loại |
| d | Bấm Esc giữa chừng | 5 |
| e | Hai công cụ song song, một cái cần cấp quyền | 5 |
| f | Tắt Desktop khi phiên đang chờ, mở lại | 2 |
| g | Phiên con, `claude -p`, phiên theo lịch | 2 mỗi loại |
| h | `claude --desktop --resume <id>` với phiên đang mở và đã đóng | 3 mỗi loại |

Song song, ghi `claude agents --json` mỗi 2 giây.

- [x] **Step 5: Đo hook.** 100 lần chạy `record.sh` dạng nháp với payload 1 MB. Đạt: p95 dưới 100 ms.

- [x] **Step 6: Viết `0001-session-signals.md`:** từng câu đạt hay không, trường thật, thứ tự sự kiện của (a), (b), (d), (e), cách nhận ra từng loại phiên ở (g). Bỏ hết nội dung riêng. Lưu payload mẫu đã làm sạch vào `packages/daemon/test/fixtures/hooks/`.

- [x] **Step 7: Gỡ plugin thử, xóa dữ liệu nháp, commit.**

- [x] **Step 8: DỪNG, báo kết quả cho chủ dự án.** Theo spec, phải bàn lại thiết kế nếu không nhận được sự kiện từ Desktop bằng cả hai cách, hoặc không phân biệt được "đang hỏi" với "xong". Kết quả khác giả định trong Task 3 hoặc 5 thì sửa kế hoạch trước khi đi tiếp.

---

## Bước 1

### Task 2: Khung dự án và luật đọc tin nhắn

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.config.ts`, `packages/core/{package.json,tsconfig.json}`, `packages/core/src/message.ts`
- Test: `packages/core/test/message.test.ts`

**Interfaces:**
- Produces: `classifyMessage(text: string): 'asking' | 'done_unseen'`; `excerpt(text: string): string`

- [ ] **Step 1: Dựng workspace** với script gốc `test`, `lint`, `typecheck`, `build`. TypeScript `strict`.

- [ ] **Step 2: Viết test (chưa đạt)**

```ts
test.each([
  ['Đã sửa xong. Bạn muốn giữ nút cũ không?', 'asking'],
  ['Which one do you want?\n\n- A\n- B', 'asking'],        // câu hỏi kèm danh sách lựa chọn
  ['Sao lại lỗi? Do thiếu khóa.\n\nĐã sửa xong.', 'done_unseen'],  // chỉ hỏi ở đoạn trước
  ['Chọn A hay B? Tôi nghiêng về A.', 'asking'],            // hỏi trong đoạn cuối
  ['Xem https://x.dev/?id=1', 'done_unseen'],
  ['Chạy `ls ?.txt`', 'done_unseen'],
  ['Xong.\n\n```sh\necho ok?\n```', 'done_unseen'],
  ['全部完成？', 'asking'],
  ['', 'done_unseen'],
])('%s → %s', (text, expected) => expect(classifyMessage(text)).toBe(expected))

test('excerpt giữ 500 ký tự cuối, không cắt đôi emoji', () => {
  expect([...excerpt('a'.repeat(600) + '👍')]).toHaveLength(500)
  expect(excerpt('a'.repeat(600) + '👍').endsWith('👍')).toBe(true)
})
```

- [ ] **Step 3: Chạy** `pnpm test`. Mong đợi: FAIL, chưa có `classifyMessage`.
- [ ] **Step 4: Viết hai hàm.** Bỏ khối code, code trong dòng và URL trước, rồi xét đoạn cuối (cách nhau bằng dòng trống) có `?` hoặc `？`. Đoạn cuối là danh sách (`-`, `*`, `1.`) thì xét cả đoạn ngay trước.
- [ ] **Step 5: Chạy** `pnpm test && pnpm typecheck`. Mong đợi: PASS.
- [ ] **Step 6: Commit** `feat(core): classify the last message of a session`

### Task 3: Máy trạng thái phiên

**Files:**
- Create: `packages/core/src/types.ts`, `packages/core/src/session.ts`
- Test: `packages/core/test/session.test.ts`

**Interfaces:**
- Consumes: `classifyMessage`, `excerpt`
- Produces:

```ts
type Turn = 'working' | 'needs_permission' | 'asking' | 'interrupted' | 'done_unseen' | 'seen'
type SessionKind = 'interactive' | 'scheduled' | 'subagent' | 'headless' | 'unknown'
type SessionEvent = {
  sessionId: string; at: number; cwd: string; kind: SessionKind
  type: 'started' | 'prompt' | 'auto_prompt' | 'permission_wait' | 'question_wait' | 'tool_start' | 'tool_end' | 'stopped' | 'ended'
  tool?: string; lastMessage?: string
  hostSessionId?: string       // CLAUDE_CODE_HOST_SESSION_ID, để mở phiên
  fromSubagent?: boolean       // payload có agent_id
  subagentsRunning?: boolean   // Stop khi background_tasks còn loại subagent
}
type Session = {
  sessionId: string; cwd: string; title: string | null; kind: SessionKind
  turn: Turn; alive: boolean; since: number; startedAt: number; lastEventAt: number
  handledAt: number | null; excerpt: string | null; waitingTool: string | null
  pollMismatch: number
  hostSessionId: string | null
  heldQuestion: string | null  // câu hỏi còn treo khi agent con báo về
  awaitingSubagents: boolean
}
type LiveSession = { sessionId: string; cwd: string; name: string | null; status: 'busy' | 'waiting' | 'idle'; startedAt: number }

applyEvent(prev: Session | null, e: SessionEvent): Session
reconcile(known: Session[], live: LiveSession[], now: number): Session[]
markSeen(s: Session, now: number): Session
isWaiting(turn: Turn): boolean   // needs_permission, asking, interrupted, done_unseen
```

- [ ] **Step 1: Viết test (chưa đạt).** Mỗi dòng là một test:

| Test | Kết quả |
|---|---|
| `prompt` | `working`; `excerpt` null |
| `permission_wait` với `tool: 'Bash'` | `needs_permission`, `waitingTool` = `'Bash'` |
| đang chờ quyền Bash, `tool_end` của `Read` | vẫn `needs_permission` |
| đang chờ quyền Bash, `tool_end` của `Bash` | `working` |
| đang chờ quyền, `tool_start` mới | `working` |
| `question_wait` rồi `tool_end` của `AskUserQuestion` | `asking` rồi `working` |
| `stopped` với câu hỏi / câu thường | `asking` / `done_unseen`, có `excerpt` |
| `ended` khi `asking` bằng chữ | vẫn `asking`, `alive` = false |
| `ended` khi `working` | `interrupted` |
| `ended`, hoặc không còn trong `live`, khi chờ quyền hoặc chờ `AskUserQuestion` | `interrupted`, `alive` = false (ô hỏi mất theo tiến trình) |
| `ended` rồi `started` khi `asking` bằng chữ hoặc `interrupted` | giữ `turn`, `since`, `excerpt`; `alive` = true |
| sự kiện có `at` nhỏ hơn `lastEventAt` | trạng thái không đổi |
| cùng một sự kiện áp hai lần | kết quả giống một lần |
| `since` khi trạng thái không đổi | giữ nguyên |
| `markSeen` khi đang chờ / khi `working` | `seen` + `handledAt` / không đổi |
| đang chờ → `prompt` | `handledAt` được đặt; chờ lại thì về null |
| `reconcile`: `working`, không còn trong `live` | `interrupted`, `alive` = false |
| `reconcile`: `asking` bằng chữ, không còn trong `live` | vẫn `asking`, `alive` = false |
| `reconcile`: `working` nhưng `idle` một lần / hai lần liền | không đổi / `seen` |
| `reconcile`: đang chờ nhưng `busy` một lần / hai lần liền | không đổi / `working` |
| `reconcile`: phiên lạ, `busy` / `waiting` / `idle` | tạo mới `working` / `needs_permission` / `done_unseen` |
| `reconcile`: `working` nhưng `waiting` hai lần liền | `needs_permission`, `waitingTool` null |
| `reconcile`: chờ quyền hoặc chờ `AskUserQuestion`, nhưng `idle` hai lần liền | `seen` (người dùng đã từ chối hoặc bấm Esc) |
| `reconcile`: `asking` bằng chữ (`waitingTool` null) và `idle` | vẫn `asking` |
| `stopped` câu thường với `subagentsRunning` | `working`, `awaitingSubagents`; `idle` không đổi trạng thái này |
| `asking` → `auto_prompt` → `stopped` câu thường | `asking`, `excerpt` là câu hỏi cũ |
| `asking` → `prompt` → `stopped` câu thường | `done_unseen` |
| đang chờ quyền, `tool_start` có `fromSubagent` | vẫn `needs_permission` |
| `hostSessionId` có trong một sự kiện | giữ lại khi sự kiện sau không có |
| `reconcile`: có `name` | cập nhật `title`; `name` null thì giữ tên cũ |

- [ ] **Step 2: Chạy** `pnpm test session`. Mong đợi: FAIL.
- [ ] **Step 3: Viết `session.ts`.** Hàm thuần, không gọi đồng hồ. `pollMismatch` đếm số lần đối chiếu liền nhau bị lệch, về 0 khi khớp hoặc có sự kiện mới. Thứ tự sự kiện phải khớp `0001-session-signals.md`.
- [ ] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(core): track whose turn it is for each session`

### Task 4: Bảng và bản dịch

**Files:**
- Create: `packages/core/src/board.ts`, `packages/core/src/i18n/{index.ts,en.json,vi.json}`
- Test: `packages/core/test/board.test.ts`, `packages/core/test/i18n.test.ts`

**Interfaces:**
- Consumes: `Session`, `isWaiting`
- Produces:

```ts
type Row = { sessionId: string; title: string; project: string; cwd: string; turn: Turn; alive: boolean; since: number; excerpt: string | null; waitingTool: string | null }
type Board = { waiting: Row[]; old: Row[]; working: Row[] }
buildBoard(sessions: Session[], now: number): Board
type Lang = 'en' | 'vi'
t(lang: Lang, key: string, vars?: Record<string, string | number>): string
formatWait(lang: Lang, ms: number): string   // "21 phút" / "21 min", "3 giờ", "2 ngày"
```

- [ ] **Step 1: Viết test (chưa đạt):**
  - Thứ tự `waiting`: nhóm `needs_permission`, `asking`, `interrupted` trước `done_unseen`; trong nhóm, `since` nhỏ nhất lên đầu.
  - `done_unseen` đúng 7 ngày còn ở `waiting`; hơn 7 ngày sang `old`. `asking` 8 ngày vẫn ở `waiting`.
  - `seen` không có ở đâu. `subagent`, `headless` không có ở đâu. `scheduled` chỉ hiện khi `needs_permission`, `asking`, `interrupted`. `unknown` hiện như `interactive`.
  - `title` null → `"<tên thư mục> HH:mm"` theo `startedAt`. `project` = tên thư mục; với `.../<repo>/.claude/worktrees/<x>` thì là `<repo>`.
  - `en.json` và `vi.json` có cùng tập khóa và cùng tên biến trong từng khóa.
  - Nhãn `vi`: `CẦN CẤP QUYỀN`, `ĐANG HỎI`, `BỊ NGẮT`, `XONG, CHƯA XEM`, `ĐANG CHẠY`. Nhãn `en`: `NEEDS APPROVAL`, `ASKING YOU`, `INTERRUPTED`, `DONE, UNSEEN`, `RUNNING`.
- [ ] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [ ] **Step 3: Viết `board.ts` và i18n.**
- [ ] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(core): build the board in English and Vietnamese`

### Task 5: Plugin và đọc payload

**Files:**
- Create: `plugin/.claude-plugin/plugin.json`, `plugin/hooks/hooks.json`, `plugin/hooks/record.sh`, `packages/daemon/src/payload.ts`
- Test: `packages/daemon/test/record.test.ts`, `packages/daemon/test/payload.test.ts`

**Interfaces:**
- Consumes: `SessionEvent`, fixtures của Task 1
- Produces: `parsePayload(raw: unknown, at: number): SessionEvent | null` (null khi không nhận ra hoặc thiếu mã phiên). File spool: `~/.turnboard/spool/<bất kỳ>.json`, thời điểm sự kiện là `mtime`.

- [ ] **Step 1: Viết test cho `record.sh` (chưa đạt),** chạy bằng `sh` với `HOME` tạm:
  - Payload hợp lệ → đúng một file `.json`, quyền 0600, không còn file tạm.
  - File chỉ có `session_id`, `cwd`, `hook_event_name`, `tool_name`, `agent_id`, `last_assistant_message` (500 ký tự cuối), `background_types` (mảng `type` của `background_tasks`), `auto_prompt` (đúng khi `prompt` bắt đầu bằng `<task-notification>`), và từ biến môi trường: `attended`, `host_session_id`. **Không có `tool_input`, `tool_response`, `prompt`.**
  - Không có thư mục spool, JSON hỏng, không có `jq`, ổ đĩa không ghi được → thoát 0, stdout rỗng.
  - 50 tiến trình cùng lúc → 50 file.
- [ ] **Step 2: Viết test cho `parsePayload` (chưa đạt)** với từng fixture: đúng `type`, `tool`, `kind`. `PreToolUse` của `AskUserQuestion` → `question_wait`; `PermissionRequest` của `AskUserQuestion` cũng → `question_wait`, của công cụ khác → `permission_wait`; `attended` là `0` → `kind: 'headless'`; `PreToolUse` khác → `tool_start`; `PostToolUse` và `PostToolUseFailure` → `tool_end`.
- [ ] **Step 3: Chạy** `pnpm test`. Mong đợi: FAIL.
- [ ] **Step 4: Viết `record.sh`:** `umask 077`, `/usr/bin/jq -c` để rút gọn, ghi file tạm rồi `mv`. `hooks.json` đặt `timeout: 1`, không đăng ký `Notification` và `SubagentStop` (không cần, xem `0001`).
- [ ] **Step 5: Viết `parsePayload`.**
- [ ] **Step 6: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 7: Commit** `feat(plugin): record session events without slowing sessions`

### Task 6: Lưu trữ và đọc spool

**Files:**
- Create: `packages/daemon/src/{paths.ts,store.ts,spool.ts}`
- Test: `packages/daemon/test/{store.test.ts,spool.test.ts}`

**Interfaces:**
- Consumes: `Session`, `parsePayload`
- Produces:

```ts
openStore(file: string): Store
interface Store { get(id: string): Session | null; all(): Session[]; save(s: Session): void; purge(now: number): void; close(): void }
drainSpool(dir: string, onEvent: (e: SessionEvent) => void): Promise<number>
watchSpool(dir: string, onEvent: (e: SessionEvent) => void): { stop(): void }
turnboardHome(): string   // TURNBOARD_HOME hoặc ~/.turnboard
```

- [ ] **Step 1: Viết test (chưa đạt):**
  - Lưu rồi mở lại file: `Session` giống hệt.
  - `purge`: `handledAt` 30 ngày trước thì giữ; hơn 30 ngày thì xóa dòng. Phiên đang chờ 60 ngày vẫn còn cả đoạn trích.
  - `drainSpool` đọc theo `mtime` tăng dần, xóa file đã xử lý; file hỏng chuyển vào `spool/bad/` và không chặn file sau.
  - Daemon tắt giữa lúc đọc: chỉ xóa file **sau** khi `onEvent` trả về, đọc lại không làm sai trạng thái.
  - `spool/bad/` giữ tối đa 100 file.
- [ ] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [ ] **Step 3: Viết code.** `node:sqlite`, chế độ WAL, bảng `sessions` và `meta(schema_version)`. `watchSpool` quét thư mục mỗi giây (`fs.watch` trên macOS bỏ sót sự kiện).
- [ ] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(daemon): store sessions and drain the event spool`

### Task 7: Gọi Claude Code và động cơ

**Files:**
- Create: `packages/daemon/src/{claude.ts,engine.ts}`
- Test: `packages/daemon/test/{claude.test.ts,engine.test.ts}`, `packages/daemon/test/fixtures/fake-claude.mjs`

**Interfaces:**
- Consumes: Task 3, 4, 6
- Produces:

```ts
createClaude(bin: string): Claude
interface Claude { version(): Promise<string>; listSessions(): Promise<LiveSession[]>; open(s: { sessionId: string; hostSessionId: string | null; cwd: string }): Promise<void> }
createEngine(o: { store: Store; claude: Claude; spoolDir: string; now?: () => number }): Engine
interface Engine { start(): Promise<void>; stop(): Promise<void>; board(): Board; markSeen(ids: string[]): void; open(id: string): Promise<void>; onChange(cb: (b: Board) => void): () => void }
```

- [ ] **Step 1: Viết test (chưa đạt)** với `fake-claude.mjs`:
  - `listSessions` đọc đúng JSON; lệnh lỗi, quá 5 giây hoặc JSON hỏng → ném lỗi, và engine **giữ nguyên trạng thái**, không đánh dấu phiên là bị ngắt.
  - `open`: có `hostSessionId` thì mở `claude://claude.ai/epitaxy/<mã>` bằng `/usr/bin/open`; không có thì `claude --desktop --resume <sessionId>`. Dùng `execFile`, không qua shell. Từ chối mã không khớp `^local_<UUID>$` hoặc UUID.
  - Khởi động: đọc spool cũ trước, đối chiếu sau.
  - `onChange` chỉ gọi khi nội dung bảng đổi.
  - Mỗi 15 giây đối chiếu một lần; lần trước chưa xong thì bỏ qua lần này. `purge` chạy lúc khởi động và mỗi 24 giờ.
  - Tắt và mở lại engine: phiên đang `asking` vẫn trên bảng.
- [ ] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [ ] **Step 3: Viết code.** Lệnh mở lỗi thì ném `OpenUnsupported`, web hiện nút chép lệnh `claude --desktop --resume <mã>`.
- [ ] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(daemon): keep the board in step with running sessions`

### Task 8: HTTP và bảo vệ

**Files:**
- Create: `packages/daemon/src/{http.ts,main.ts}`
- Test: `packages/daemon/test/http.test.ts`

**Interfaces:**
- Consumes: `Engine`
- Produces: `startServer(o: { engine: Engine; token: string; port: number; webRoot: string }): Promise<{ url: string; close(): Promise<void> }>` và các đường:

| Đường | Việc |
|---|---|
| `POST /api/login` `{token}` | Đặt cookie `HttpOnly; SameSite=Strict`, một năm |
| `GET /api/board` | `Board` |
| `GET /api/events` | SSE, gửi `Board` khi đổi; giữ kết nối mỗi 30 giây |
| `POST /api/seen` `{ids}` | Đánh dấu đã xem |
| `POST /api/sessions/:id/open` | 204; 501 khi không hỗ trợ |
| `GET /*` | File web |

- [ ] **Step 1: Viết test (chưa đạt):**
  - Không cookie → 401 với mọi `/api/*` trừ `login`. Token sai → 401.
  - `Host: evil.test:4747` → 403. `Origin` khác → 403.
  - Server chỉ nghe `127.0.0.1`.
  - `GET /../../etc/passwd` và bản mã hóa URL → 404.
  - Body quá 64 KB → 413. `ids` không phải mảng chuỗi → 400.
  - Có header CSP `default-src 'self'`.
  - SSE gửi ngay bảng hiện tại khi vừa nối.
- [ ] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [ ] **Step 3: Viết code** bằng `node:http`, so sánh token bằng `timingSafeEqual`. `main.ts` đọc `~/.turnboard/config.json` (`port`, `claudeBin`, `lang`) và `token`. Cổng bận → thoát với lỗi rõ.
- [ ] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(daemon): serve the board to this machine only`

### Task 9: Bản mẫu

- [x] **Step 1: Làm bản mẫu** với dữ liệu bịa. Hai bản phẳng (bảng ga tàu, đoàn tàu) không được chọn; bản quán ăn 3D được duyệt ngày 2026-12-31.
- [x] **Step 2: Kiểm tra** ở 1862, 1440 và 420 px, bàn phím, giảm chuyển động, cảnh đứng yên khi không có gì đổi.
- [x] **Step 3: Chủ dự án duyệt hình.** Code của bản mẫu được viết lại trong `packages/web`; bản mẫu không vào git.

### Task 10: Web thật

**Files:**
- Create: `packages/web/` như cấu trúc file ở trên
- Test: `packages/web/test/*.test.{ts,tsx}`, `packages/web/e2e/board.spec.ts`

**Interfaces:**
- Consumes: các đường HTTP của Task 8; `Board`, `Row`, `t`, `formatWait` của Task 4; hình đã duyệt ở Task 9
- Produces: `packages/web/dist/` cho `webRoot`; `pickChefs(board: Board, places: number): { rows: Row[]; outside: number }`; `assignNumbers(previous: Map<string, number>, ids: string[]): Map<string, number>`; `createWorld(host: HTMLElement, onSelect: (id: string | null) => void): World`

- [x] **Step 1: Viết test (chưa đạt):**
  - Tiêu đề tab là `(2) Turnboard` khi `waiting` có 2 dòng, `Turnboard` khi 0. `old` không tính.
  - `title` là `<img src=x onerror=alert(1)>` hiện nguyên văn.
  - `pickChefs`: việc gấp, rồi đang chạy, rồi xong chưa xem; không lấy `old`; số còn lại vào `outside`.
  - `assignNumbers`: số của một phiên không đổi khi phiên khác tới hoặc rời; số trống nhỏ nhất được dùng lại.
  - Bàn phím: mũi tên chọn phiếu, Enter mở, Esc đóng và trả tiêu điểm về phiếu. Phiếu biến mất thì tiêu điểm sang phiếu còn lại.
  - "Đã xem" cho một phiếu, cho cả nhóm "Xong, chưa xem" và cho "Việc cũ" gọi `POST /api/seen` đúng `ids`.
  - `open` trả 501 → hiện nút chép lệnh. Mất kết nối SSE → hiện "Mất kết nối", tự nối lại. 401 → chỉ cách mở lại.
  - Không tạo được cảnh 3D → phiếu vẫn dùng được.
- [x] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [x] **Step 3: Viết giao diện** theo bản mẫu. Đầu bếp `i` ra đúng chỗ `i` ở quầy, nằm giữa hai bếp phía sau, để không che nhau. Font đóng gói kèm, có đủ dấu tiếng Việt. Ngôn ngữ mặc định theo trình duyệt, lưu lựa chọn. Chuông mặc định tắt. Phần 3D tải sau phiếu.
- [x] **Step 4: Viết e2e** với daemon thật và `fake-claude`: thả một file vào spool → phiếu hiện trong 2 giây; bấm "Đã xem" → phiếu biến mất và không trở lại khi tải lại trang. Chạy axe, không lỗi nghiêm trọng, ở cả hai ngôn ngữ.
- [x] **Step 5: Đo lúc rảnh:** để yên quá 30 giây thì không còn khung hình nào được yêu cầu, kể cả khi phút đổi.
- [x] **Step 6: Chạy** `pnpm test && pnpm e2e`. Mong đợi: PASS.
- [x] **Step 7: Commit** `feat(web): show sessions as a small 3D restaurant`

### Task 11: Cài, chạy, kiểm tra, gỡ

**Files:**
- Create: `packages/cli/src/{index.ts,install.ts,launchd.ts,doctor.ts}`
- Test: `packages/cli/test/*.test.ts`

**Interfaces:**
- Consumes: `main.ts`, `Claude.version`, `turnboardHome`
- Produces: lệnh `turnboard install | start | stop | open | status | doctor | uninstall`; `buildPlist(o: { node: string; entry: string; home: string }): string`; `runDoctor(): Promise<Check[]>` với `Check = { id: string; ok: boolean; detail: string; fix?: string }`

- [x] **Step 1: Viết test (chưa đạt)** với `HOME` tạm, `claude` và `launchctl` giả:
  - `install` tạo thư mục 0700, `token` 0600 dài 32 byte ngẫu nhiên, lưu đường dẫn tuyệt đối của `claude` vào `config.json`, cài plugin, hỏi tự chạy khi đăng nhập (mặc định có). Chạy lần hai không đổi token.
  - `buildPlist`: đường dẫn `node` tuyệt đối, `RunAtLoad`, tự bật lại khi crash nhưng không khi thoát bình thường, thoát ký tự XML đúng.
  - `doctor` báo riêng từng lỗi kèm cách sửa: không có `jq`, `node` trong plist không còn tồn tại, không tìm thấy `claude`, plugin chưa bật, daemon không chạy, cổng bận, spool còn file cũ hơn 1 phút.
  - `uninstall` gỡ plugin, dịch vụ và thư mục spool; hỏi riêng trước khi xóa dữ liệu, trả lời không thì `turnboard.db` còn nguyên.
  - Mọi câu chữ có ở cả hai ngôn ngữ.
- [x] **Step 2: Chạy** `pnpm test`. Mong đợi: FAIL.
- [x] **Step 3: Viết code.** Label dịch vụ `io.github.vanhuy-30.turnboard`. `open` mở `http://127.0.0.1:<port>/#t=<token>`; web đổi token lấy cookie rồi xóa phần `#`.
- [x] **Step 4: Chạy** `pnpm test`. Mong đợi: PASS.
- [x] **Step 5: Commit** `feat(cli): install, check and remove Turnboard`

### Task 12: Đóng gói, tài liệu, dùng thật

**Files:**
- Create: `scripts/pack.mjs`, `.github/workflows/ci.yml`, `README.md`, `README.vi.md`, `LICENSE`, `CHANGELOG.md`, `docs/privacy.md`

- [ ] **Step 1: `pnpm pack:release`** gói CLI, daemon, web, plugin thành một file `turnboard-<version>.tgz` không có thư viện cần cài thêm. Test: cài file đó vào thư mục tạm, `turnboard --version` chạy và mọi file cần có đều nằm trong gói.
- [ ] **Step 2: CI trên macOS:** typecheck, lint, test, e2e, build, đóng gói, Node 22 và 24.
- [ ] **Step 3: README hai ngôn ngữ:** Turnboard làm gì, ảnh thật với dữ liệu bịa, cài bằng 2 lệnh (`npm i -g <link bản phát hành>` và `turnboard install`), dữ liệu nào được lưu, cách gỡ. `LICENSE` là MIT.
- [ ] **Step 4: Chạy toàn bộ** `pnpm typecheck && pnpm lint && pnpm test && pnpm e2e && pnpm build`. Mong đợi: PASS hết. Commit.
- [ ] **Step 5: DỪNG, hỏi chủ dự án** trước khi cài lên máy thật, push, mở PR và phát hành `v0.1.0`.
- [ ] **Step 6: Kiểm tra trên máy thật:** lặp lại tình huống a, b, c, d, f của Task 1 và xem bảng; tắt daemon rồi chạy một phiên, phiên không bị ảnh hưởng; khởi động lại máy, việc đang chờ vẫn còn.
- [ ] **Step 7: Dùng thật, song song với viết spec bước 2.** Ghi lại mỗi lần phải tự tìm một phiên trong Desktop mà bảng không có. Đạt: 0 lần.
