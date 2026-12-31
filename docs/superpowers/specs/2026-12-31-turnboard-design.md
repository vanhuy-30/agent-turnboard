# Turnboard: thiết kế

- Ngày: 2026-12-31
- Trạng thái: đã duyệt ngày 2026-12-31. Cùng ngày, chủ dự án đổi giao diện từ bảng ga tàu sang quán ăn 3D (mục 4 và 8)
- Phạm vi: thiết kế chung cho cả dự án, chi tiết cho bước 0 và 1. Bước 2, 3, 4 sẽ có spec chi tiết riêng trước khi làm.

Chỗ nào ghi **(đề xuất)** là lựa chọn của người viết spec, chưa phải yêu cầu của chủ dự án.

## 1. Vì sao

Chủ dự án làm việc hằng ngày trên Claude Code (Claude Desktop), với nhiều repo cá nhân và công ty. Claude Desktop đã khá ổn, nhưng:

- Nhiều phiên chạy riêng rẽ, nên hay quên phiên nào đang chờ mình.
- Nhiều phiên cùng cần máy ảo iOS, trong khi máy chỉ có 16 GB RAM.
- Muốn giao trọn một việc cho agent, để nó tự quyết trong giới hạn và chỉ hỏi khi cần.

Turnboard trả lời một câu: **"Các việc của tôi đang tới đâu, và việc nào đang chờ tôi?"**

Lời hứa của sản phẩm: **giao một việc, nhận lại PR kèm bằng chứng, và chỉ bị hỏi khi thật sự cần.**

## 2. Mục tiêu

1. Thấy mọi phiên Claude Code trên máy ở một chỗ, biết phiên nào đang chờ và chờ điều gì.
2. Giao việc từ nhiều nguồn, chạy theo quy trình hợp với tính chất từng việc.
3. Agent tự quyết trong giới hạn rõ ràng; giới hạn được chặn bằng code.
4. Số phiên và máy ảo chạy cùng lúc hợp với cấu hình máy.
5. Tự chọn model và effort theo mức việc.
6. Giao diện sinh động, có bản sắc: một quán ăn Việt 3D.
7. Tiếng Anh và tiếng Việt.
8. Dễ cài, dễ dùng, dễ chia sẻ. Repo có test, CI, tài liệu và bản phát hành rõ ràng.

### Không làm

- Không thay Claude Desktop: không có khung chat hay trình xem diff riêng.
- Không làm biểu đồ, thống kê token, bảng nhiều cột.
- Không làm bản nhiều người dùng, tài khoản hay server trên mạng.
- Không hỗ trợ agent khác ngoài Claude Code trong các bước này.
- Không tự viết phần quản lý máy ảo (dùng Simlock).

### Thế nào là hỏng, dù chạy đúng

- Turnboard trở thành thêm một thứ phải trông.
- Danh sách chờ dài và nhiều thứ không đáng, nên bị bỏ qua.
- Agent báo xong nhưng chủ dự án vẫn phải tự kiểm tra lại từ đầu.
- Phải thêm file Turnboard vào repo công ty.

## 3. Ràng buộc

- macOS trước. Máy tham chiếu: 8 nhân, 16 GB RAM, Xcode 27.
- Nhiều repo thuộc công ty: **không tính năng nào được cần commit, PR hay file của Turnboard trong repo.** Mọi cấu hình nằm ở `~/.turnboard/`.
- Repo Turnboard là công khai: không đưa tên công ty, tên việc hay dữ liệu thật vào code, test, ảnh chụp.
- Dữ liệu ở lại trên máy. Không telemetry.
- Turnboard chỉ điều khiển được phiên do nó mở. Phiên người dùng tự mở thì nó chỉ theo dõi, và (từ bước 3) giữ trật tự máy ảo.

## 4. Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **A. App trên máy + plugin (đã chọn)** | Có bảng luôn mở, theo dõi mọi phiên, giao việc trọn flow | Phụ thuộc cách Claude Code báo trạng thái |
| B. Chỉ plugin | Ít code nhất | Không có bảng, không xếp hàng được giữa các phiên |
| C. Tự xây bộ điều phối | Kiểm soát nhiều nhất | Phải làm lại chat, cấp quyền, khôi phục lỗi |

Chọn A vì mục tiêu 1 và 4 cần một phần chạy nền và một bảng để nhìn; việc chạy agent vẫn để Claude Code lo.

Về giao diện, đã làm thử hai bản phẳng: bảng ga tàu và các đoàn tàu. Chủ dự án thấy cả hai không có gì đặc biệt và bản đầu khó đọc. Chọn **quán ăn Việt 3D**: vui, riêng, và khớp với các bước sau (việc là phiếu gọi món, máy ảo là bếp dùng chung, PR là món bưng ra). Hai điểm yếu của 3D được xử lý bằng cách để chữ trên phiếu phẳng bên cạnh, và chỉ vẽ lại cảnh khi có gì đổi.

Đã có repo làm một phần: Claude Code Agent Monitor (theo dõi phiên), Simlock (máy ảo), Agent Orchestrator (chạy nhiều agent). Turnboard dùng Simlock, và khác hai repo còn lại ở chỗ: danh sách chỉ gồm việc cần bạn, quy trình theo mức rủi ro, quyền tự quyết rõ ràng và bằng chứng khi xong.

## 5. Kiến trúc

```
Phiên Claude Code ──hook──→ plugin ──→ daemon (127.0.0.1) ←──→ web (quán ăn)
                                          │
                          ┌───────────────┼────────────────┐
                        core           SQLite         adapter nguồn việc
                    (luật, trạng thái)  ~/.turnboard   (GitHub, Plane...)
```

| Phần | Việc của nó | Không làm |
|---|---|---|
| `packages/core` | Trạng thái phiên và việc, luật "đến lượt bạn", luật quyền, chọn model. Hàm thuần, không đọc file hay mạng | Gọi Claude, git, mạng |
| `packages/daemon` | Nhận sự kiện, lưu SQLite, chạy lệnh, phục vụ web | Quyết định luật |
| `packages/web` | Phiếu gọi món, quán 3D, cài đặt | Giữ trạng thái riêng |
| `packages/cli` | Lệnh `turnboard`: start, stop, status, doctor, uninstall | |
| `plugin/` | Hook gửi sự kiện; từ bước 2 có thêm skill quy trình | Chứa luật |

**(đề xuất)** TypeScript, Node 22 trở lên, web dùng React và Vite, quản lý bằng pnpm workspace.

An toàn của daemon: chỉ nghe ở `127.0.0.1`, mọi yêu cầu cần token tạo lúc cài (file chỉ chủ máy đọc được), kiểm tra `Host` và `Origin` để trang web khác không gọi vào được.

## 6. Bước 0: chạy thử thật

Trả lời các câu hỏi dưới đây bằng thử nghiệm bỏ đi, trước khi viết code sản phẩm. Phải hỏi chủ dự án trước khi cài Simlock hoặc thêm hook. Kết quả ghi vào `docs/decisions/`.

| # | Câu hỏi | Đạt khi | Nếu không đạt |
|---|---|---|---|
| 1 | Hook của plugin có chạy trong phiên Claude Desktop không? | Nhận đủ sự kiện của một phiên Desktop | Ghi hook vào `~/.claude/settings.json`, có hỏi trước và có lệnh gỡ |
| 2 | Có biết được lúc phiên chờ cấp quyền, chờ chọn đáp án, và lúc hết chờ không? | Trạng thái đúng trong 5 giây, thử mỗi loại 5 lần | Không biết lý do: gộp thành "đang chờ". Không biết lúc hết chờ: coi thao tác kế tiếp của phiên là hết chờ |
| 3 | `claude agents --json` có thấy hết phiên Desktop đang mở không? | Thấy mọi phiên còn tiến trình, kèm tên và mã phiên khớp với hook | Chỉ dựa vào hook; tên dòng là thư mục và giờ |
| 4 | Mở đúng phiên từ bên ngoài được không (`claude --desktop --resume <id>`)? | Mở đúng phiên, không tạo bản sao | Nút "chép lệnh" và tên phiên để tự tìm |
| 5 | Phiên chạy nền (`claude --bg`) có dùng được cho việc giao trọn, và mở lại trong Desktop không? | Chạy, dừng, chạy tiếp và mở được | Dùng `claude -p` hoặc Agent SDK |
| 6 | Simlock ở chế độ dùng chung với Xcode có chạy với Flutter và máy ảo của Claude Desktop không? | Hai phiên xin máy, phiên sau phải chờ, không phiên nào chiếm nhầm | Turnboard chỉ cho một phiên dùng máy ảo mỗi lúc, bằng khóa đơn giản |

Kiểm tra thêm ở câu 1: hook có phân biệt được phiên thường, phiên con, phiên chạy ngầm và phiên theo lịch không. Nếu không, hiện hết và cho ẩn theo thư mục.

Câu 1 đến 4 làm trước bước 1, câu 5 trước bước 2, câu 6 trước bước 3.

**Điểm dừng:** xong câu 1 đến 4 thì báo kết quả cho chủ dự án trước khi viết code sản phẩm. Phải bàn lại thiết kế, không tự dùng phương án thay thế, nếu: không nhận được sự kiện từ phiên Desktop bằng cả hai cách; hoặc không phân biệt được "đang hỏi" với "xong".

## 7. Bước 1: danh sách chờ

**Cập nhật sau bước 0:** Claude Desktop đã tự đánh dấu phiên đang hỏi, kể cả câu hỏi viết bằng chữ. Vì vậy bước 1 làm gọn: giá trị riêng của nó là chỉ hiện việc cần bạn, kèm nội dung và thời gian chờ, và giữ lại phiên đã xong tới khi bạn bấm "Đã xem". Phần còn lại là nền cho bước 2. Chi tiết: `docs/decisions/0001-session-signals.md`.

### Trạng thái một phiên

Mỗi phiên có **hai thông tin độc lập**. Claude Desktop tự tắt tiến trình của phiên rảnh, nên tiến trình không còn là chuyện bình thường và không nói lên phiên có đang chờ bạn hay không.

**Đến lượt ai:**

| Trạng thái | Nghĩa | Đến lượt bạn? |
|---|---|---|
| Đang chạy | Agent đang làm | Không |
| Cần cấp quyền | Chờ duyệt một thao tác | Có |
| Đang hỏi | Chờ chọn đáp án, hoặc tin nhắn cuối kết thúc bằng câu hỏi | Có |
| Bị ngắt | Tiến trình mất khi agent đang chạy | Có |
| Xong, chưa xem | Trả lời xong, không hỏi gì | Có, ưu tiên thấp hơn |
| Đã xem | Bạn đã trả lời hoặc bấm "Đã xem" | Không |

**Tiến trình:** còn hoặc không còn. Chỉ hiện là một dấu nhỏ trên dòng. Phiên đang đến lượt bạn thì **vẫn nằm trên bảng** dù đã đóng Desktop, tắt daemon hay khởi động lại máy. Phiên "Đã xem" thì ẩn khỏi bảng.

Luật:

- Phiên chỉ rời nhóm "đến lượt bạn" khi bạn **gửi tin nhắn mới, trả lời câu hỏi, duyệt hoặc từ chối quyền, hoặc bấm "Đã xem"**. Chỉ mở ra xem thì chưa tính.
- "Kết thúc bằng câu hỏi" xét bằng quy tắc: đoạn cuối của tin nhắn cuối có dấu `?`, bỏ qua phần code và link. Nếu đoạn cuối là danh sách thì xét cả đoạn ngay trước nó, vì câu hỏi hay kèm danh sách lựa chọn. Không gọi AI. Đoán sai chỉ làm việc nằm nhầm nhóm, không làm mất việc.
- Thứ tự: cần cấp quyền, đang hỏi và bị ngắt trước, chưa xem sau; trong mỗi nhóm, chờ lâu nhất lên đầu.
- Phiên trong Claude Desktop và terminal đều hiện. Phiên con do agent tự mở và lệnh chạy ngầm (`claude -p`) không hiện. Phiên theo lịch chỉ hiện khi cần cấp quyền, đang hỏi hoặc bị ngắt **(đề xuất)**.
- Tên dòng lấy từ tên phiên mà `claude agents --json` trả về, lưu lại để còn dùng khi phiên đã đóng. Không có tên thì dùng tên thư mục và giờ bắt đầu; không lưu câu lệnh của người dùng để làm tên.
- Mục "Xong, chưa xem" quá 7 ngày gom vào một dòng "Việc cũ" **(đề xuất)**.

### Sự kiện

Hook gửi: mã phiên, thư mục, loại sự kiện, thời điểm, tên công cụ đang chờ và tin nhắn cuối. Từ `claude agents` lấy thêm tên phiên. Để hiện nội dung đang chờ trên bảng, Turnboard lưu một đoạn trích: tối đa 500 ký tự cuối trong tin nhắn cuối của agent, chỉ trên máy. Đoạn trích bị xóa 30 ngày sau khi phiên được xử lý; phiên còn chờ thì chưa xóa **(đề xuất)**. Hội thoại gốc trong Claude Code không bị đụng tới.

Hook **không bao giờ được làm chậm hoặc chặn phiên**: giới hạn 1 giây, luôn thoát thành công. Daemon tắt thì hook ghi vào một file chờ; daemon bật lại sẽ đọc bù. Sự kiện trùng hoặc đến sai thứ tự không làm sai trạng thái.

Mỗi 15 giây, daemon đối chiếu với `claude agents --json` để thấy phiên mở trước khi cài và phát hiện phiên đã chết.

### Màn hình

```
┌ Turnboard   14:41  VI|EN ┐
│ 2 phiên chờ bạn          │        (quán ăn 3D)
│ ┌ 1  Sửa lỗi đăng nhập ┐ │   đầu bếp 3 đang nấu
│ │  Muốn làm cách nào?  │ │   đầu bếp 1 giơ bảng "?"
│ │  Đang hỏi    21 phút │ │   đầu bếp 2 bưng món ra quầy
│ └──────────────────────┘ │
│ ┌ 2  Trang giới thiệu  ┐ │
│ Đang nấu: 1              │
└──────────────────────────┘
```

Bên trái là các phiếu, đủ để dùng Turnboard mà không cần nhìn quán. Bấm một phiếu hoặc một đầu bếp để xem: nội dung đang chờ, thư mục, thời gian chờ, nút **Mở phiên** và **Đã xem**. Dùng được hoàn toàn bằng bàn phím.

Tiêu đề tab hiện số việc đang chờ, ví dụ `(2) Turnboard`. Không gửi thêm thông báo: Claude Desktop đã có thông báo và nó không giải quyết được vấn đề.

### Cài và chạy

- Cài từ repo GitHub công khai; chưa cần đưa lên npm ở bước này.
- Lúc cài, Turnboard hỏi có tự chạy khi đăng nhập máy không (khuyên có). Nếu có thì dùng dịch vụ của macOS, tự bật lại khi crash; nếu không thì chạy bằng `turnboard start`.
- Gỡ thì xóa hook, dịch vụ và hỏi riêng trước khi xóa dữ liệu.

### Xong bước 1 khi

- Cài bằng không quá 2 lệnh, gỡ sạch bằng 1 lệnh; `turnboard doctor` chỉ ra được phần nào đang hỏng.
- Dùng thật song song với lúc viết spec bước 2, không chờ hết một tuần: mọi phiên đang chờ đều có trên bảng, và không phiên nào phải tự lục trong Desktop mới thấy.
- Tắt daemon không ảnh hưởng gì tới phiên Claude Code.
- Tắt Desktop, tắt daemon và khởi động lại máy đều không làm mất việc nào đang chờ.

## 8. Giao diện: quán ăn 3D

Người dùng là chủ quán. Mỗi phiên là một đầu bếp, tạp dề theo màu dự án, số trên đầu trùng với số trên phiếu.

| Trạng thái | Trong quán |
|---|---|
| Đang chạy | Đứng bếp xào nấu |
| Đang hỏi / Cần cấp quyền | Ra quầy giơ bảng `?` / `!` |
| Xong, chưa xem | Bưng tô phở ra quầy |
| Bị ngắt | Gục đầu cạnh bếp bốc khói đen |
| Đã xem | Ra về |

- **Chữ cần đọc luôn nằm trên phiếu**, không nằm trong cảnh 3D. Trình đọc màn hình bỏ qua cảnh.
- **Màu vàng chỉ có một nghĩa: đến lượt bạn.** Trạng thái luôn có chữ, không chỉ dựa vào màu.
- Quán có 8 bếp. Nhiều phiên hơn thì ưu tiên việc gấp, rồi phiên đang chạy, rồi việc xong chưa xem; số còn lại hiện ở biển "+N ngoài cửa". Phiếu thì luôn hiện đủ.
- Cảnh chỉ chuyển động một lúc sau khi có gì đổi hoặc khi người dùng đang xoay, rồi đứng yên hẳn. Trang mở cả ngày: lúc không có gì đổi, CPU gần như bằng 0.
- Trời và đèn theo giờ trong ngày. Không có việc chờ thì quán vắng, chỉ còn phiên đang nấu và con mèo.
- Tiếng chuông khi có phiên mới cần bạn: mặc định tắt.
- Máy bật giảm chuyển động thì đổi trạng thái tức thì, đầu bếp không đi lại.
- Trình duyệt không chạy được 3D thì phiếu vẫn dùng bình thường. Phần 3D tải sau phiếu.
- Độ tương phản của chữ đạt WCAG AA.
- Từ bước 2: PR được merge thì món được bưng ra bàn; cuối ngày có hóa đơn tổng kết.

Hình đã được chủ dự án duyệt qua bản mẫu ngày 2026-12-31.

## 9. Ngôn ngữ

- Giao diện, lệnh, thông báo lỗi và README có đủ tiếng Anh và tiếng Việt. Đổi bằng một nút, mặc định theo ngôn ngữ máy.
- Chữ nằm trong file dịch; CI báo lỗi nếu một bên thiếu khóa. Font phải có đủ dấu tiếng Việt, kể cả trên biển hiệu.
- Agent hỏi và báo cáo theo ngôn ngữ đã chọn. Commit, PR và code theo quy ước của từng repo.

## 10. Bước 2: giao một việc trọn vẹn

Phần này chốt hướng; chi tiết ở spec riêng sau bước 1.

**Nguồn việc:** nhập tay và GitHub (qua `gh` đã đăng nhập, không giữ thêm token). Mỗi nguồn là một adapter đưa việc về dạng chung: tiêu đề, mô tả, link, project. Mặc định chỉ đọc, không ghi ngược về nguồn.

**Trước khi chạy**, mỗi việc có một phiếu: mức, các bước, tiêu chí xong, model, giới hạn thời gian. Người dùng xem và sửa được.

| Mức | Ví dụ | Các bước | Model, effort | Tối đa |
|---|---|---|---|---|
| Nhỏ | Chữ, màu, tài liệu | Sửa → kiểm tra → PR | Sonnet, medium | 30 phút |
| Thường | Sửa lỗi, tính năng | Hiểu (lỗi thì tái hiện) → kế hoạch → code và test → tự xem lại → PR | Opus, medium | 90 phút |
| Rủi ro | Tiền, dữ liệu, đăng nhập | Như Thường, thêm phiên review độc lập | Opus, high | 180 phút |

- Duyệt kế hoạch: Nhỏ không cần; Thường chỉ cần với tính năng mới; Rủi ro luôn cần.
- Việc tìm hiểu dùng mức Thường nhưng kết thúc bằng báo cáo, không sửa code.
- Mức được đề xuất bằng quy tắc (đường dẫn, từ khóa, loại việc). Không chắc thì lấy mức cao hơn. Người dùng đổi được.
- Kiểm tra hỏng 2 lần thì tăng model hoặc effort một bậc; hỏng lần 3, hoặc hết giờ, thì dừng và gọi người dùng.
- Bảng luôn hiện model đang dùng và lý do. Đổi được cho từng việc và từng project. Không đụng tới model của phiên người dùng tự mở.

**Quyền tự quyết**

| Tự làm, có ghi lại | Phải hỏi | Không bao giờ |
|---|---|---|
| Đặt tên, cách viết code, thêm test, sửa lỗi do chính nó gây ra | Đổi phạm vi, thêm thư viện, đổi database hoặc API, yêu cầu có hai cách hiểu | Merge, deploy, force push, xóa dữ liệu |

**Chặn bằng code:** agent làm trong worktree riêng và **không được tự push**. Turnboard tự push nhánh và mở PR sau khi kiểm tra đạt. Hook chặn thêm các lệnh nguy hiểm. Hook đọc lệnh không phải là rào bảo mật tuyệt đối, nên tài liệu phải khuyên bật bảo vệ nhánh chính. Nội dung việc luôn được coi là dữ liệu, không phải mệnh lệnh cho Turnboard.

**Bằng chứng khi xong:** Turnboard **tự chạy** lệnh kiểm tra của project và ghi kết quả, không dựa vào lời agent. Kèm theo: tiêu chí nào đã đạt, tóm tắt thay đổi, ảnh nếu đổi giao diện, những gì agent tự quyết, chỗ chưa chắc. Phần do agent tự khai được ghi rõ là tự khai. PR trong repo công ty không nhắc tới Turnboard.

**Quyền theo project** (trong `~/.turnboard/`):

| Chế độ | Nghĩa |
|---|---|
| Chỉ theo dõi (mặc định cho mọi repo mới) | Không giao việc được |
| Hỏi trước | Được giao việc; push và mở PR phải bấm duyệt. Dùng cho repo công ty |
| Tự mở PR | Được tự push nhánh và mở PR nháp |

**Khôi phục:** trạng thái việc lưu sau mỗi bước. Máy tắt hoặc crash thì việc dừng ở "Cần xem lại", chạy tiếp đúng phiên cũ khi người dùng bấm.

**Đo:** số việc được nhận luôn, số việc phải làm lại, số lần bị hỏi. Bước 2 đạt khi trong 10 việc thật có ít nhất 7 việc được nhận mà không phải làm lại **(đề xuất)**.

## 11. Bước 3: nhiều việc cùng lúc

- Hàng đợi, mặc định trên máy 16 GB: 3 phiên và 1 máy ảo **(đề xuất)**, chỉnh được. Phiên người dùng tự mở được tính vào số đang chạy nhưng không bị chặn.
- Máy ảo qua Simlock. Hook giữ cho phiên không dùng máy mà phiên khác đang thuê; phiên chết thì máy được trả lại.
- Simlock không cài thì phần còn lại vẫn chạy bình thường.
- Bảng hiện "Chờ máy ảo" kèm vị trí trong hàng.

## 12. Bước 4: mở rộng

- Adapter cho Plane, kèm hướng dẫn tự viết adapter. Trước khi đọc việc của công ty, chủ dự án tự xác nhận mình được phép.
- Bản cài qua npm hoặc Homebrew cho người khác, hướng dẫn hai ngôn ngữ, ảnh và video bằng dữ liệu giả.

## 13. Chất lượng repo

- `core` viết test trước, phủ mọi chuyển trạng thái. Hook và daemon có test tích hợp với sự kiện mẫu đã bỏ thông tin riêng.
- Web có test cho bàn phím, giảm chuyển động và hai ngôn ngữ.
- CI: kiểu, lint, test, đủ bản dịch. Mỗi bước là một bản phát hành có số phiên bản và ghi chú thay đổi.
- Giấy phép MIT **(đề xuất)**.

## 14. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Claude Code đổi hook hoặc lệnh | Gom mọi chỗ gọi Claude Code vào một module; `doctor` kiểm tra phiên bản |
| Claude Desktop tự làm tính năng tương tự | Mỗi bước dùng được riêng; dừng ở bước nào cũng không phí |
| Danh sách chờ quá ồn | Một nút "Đã xem" cho từng việc và cho cả nhóm; gom việc cũ |
| Phạm vi phình ra | Chỉ sang bước sau khi bước trước đạt tiêu chí xong |

## 15. Để người xây tự quyết

Thư viện SQLite, cách gửi cập nhật tới web, cổng mặc định, cấu trúc file trong từng package, chi tiết hình ảnh của quán.
