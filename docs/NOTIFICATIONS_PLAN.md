# Thông báo: hộp thông báo trong workspace và Telegram

> Trạng thái: **đang triển khai** (xem mục 8). Lập ngày 29/11/2026. Cùng ngày đổi kênh đẩy từ Zalo Bot sang **Telegram Bot** theo yêu cầu (kết quả tìm hiểu Zalo ở mục 11).

## 1. Mục tiêu

- Báo cho người dùng khi có **điểm mới**, **lịch thi** thay đổi hoặc sắp tới, **thời khóa biểu** thay đổi hoặc sắp tới giờ học, mà không cần mở workspace để kiểm tra.
- Có hai kênh:
  1. **Hộp thông báo trong workspace**: luôn có, lưu lịch sử, là nguồn chính.
  2. **Telegram**: tin nhắn tới điện thoại hoặc máy tính, đúng như PLAN.md dự kiến ban đầu.
- Không thêm yêu cầu ghi lên hệ thống trường: vẫn **chỉ GET**, đúng nhịp đồng bộ đã có.

## 2. Hiện trạng

| Phần | Tình trạng |
|---|---|
| Phát hiện thay đổi điểm | **Có.** `src/lib/mybk.ts` so sánh điểm tổng kết và điểm thành phần khi đồng bộ bảng điểm, ghi vào bảng `AcademicSyncNotification` (category `GRADE`). Lần nhập đầu không tạo thông báo. |
| Hiển thị thông báo | **Chưa có.** Không có giao diện nào đọc `AcademicSyncNotification`. |
| Phát hiện thay đổi lịch thi / TKB | **Có** (N2). |
| Đồng bộ ngầm | **Có** (N3), khi người dùng bật "Đồng bộ nền" (lưu mật khẩu SSO mã hóa). |

## 3. Kênh Telegram Bot

**Vì sao dùng Telegram Bot API:**
- Miễn phí, **không giới hạn số tin mỗi tháng**, không cần doanh nghiệp. Tạo bot bằng @BotFather trong vài phút.
- Bot **được nhắn chủ động, không giới hạn thời gian**, miễn người dùng đã bấm Start và chưa chặn bot. Đây đúng là điều Zalo Bot chưa xác nhận được.
- Có deep link để liên kết tài khoản, nút bấm trong tin (inline keyboard) và lệnh (`/today`, `/exams`…).

**Thông số chính** (Telegram Bot API):
- Gọi API: `https://api.telegram.org/bot<TOKEN>/<method>`.
- `sendMessage`:
  - `chat_id`, `text` **tối đa 4096 ký tự**, `parse_mode` (`HTML` / `MarkdownV2`);
  - `reply_markup` (nút bấm), `disable_notification` (gửi không chuông), `link_preview_options`.
- Nhận cập nhật có hai cách, không dùng cùng lúc được:
  - **Webhook**: `setWebhook` với `url` HTTPS công khai (cổng 443/80/88/8443) và `secret_token`. Telegram gửi kèm header `X-Telegram-Bot-Api-Secret-Token`.
  - **Long polling**: `getUpdates`. Dùng khi phát triển hoặc khi máy chủ không có HTTPS công khai; vẫn chạy được trên máy cá nhân, không cần tunnel.
- Giới hạn gửi: khoảng **1 tin/giây cho mỗi chat** và **khoảng 30 tin/giây toàn bot**. Vượt giới hạn trả lỗi 429 kèm `retry_after`.
- Lỗi cần xử lý:
  - **403** "bot was blocked by the user" / "user is deactivated" ⇒ ngừng gửi cho người đó;
  - **400** "chat not found" ⇒ liên kết hỏng.

**Liên kết tài khoản Telegram với workspace** (không phải gõ mã):
1. Người dùng bấm "Kết nối Telegram" trong cài đặt. Hệ thống tạo **mã liên kết ngẫu nhiên** (32 ký tự `A-Za-z0-9_-`, giới hạn của tham số start là 64), hết hạn sau 10 phút, chỉ dùng một lần. Kèm liên kết `https://t.me/<BotUsername>?start=<mã>` và mã QR để mở trên điện thoại.
2. Người dùng bấm **Start** trong Telegram, bot nhận lệnh `/start <mã>`. Hệ thống so khớp mã, lưu `chat.id`, `username`, `first_name`.
3. Bot trả lời xác nhận, cho biết đây là bot tự động của MTWorkspace, sẽ gửi những loại thông báo nào, và cách ngắt (`/stop`).
4. Ngắt liên kết: lệnh `/stop` trong bot, nút "Ngắt kết nối" trong cài đặt, hoặc người dùng chặn bot (lỗi 403 ⇒ tự đánh dấu ngắt).
5. Lệnh `/start` không có mã hoặc mã sai, hết hạn: bot hướng dẫn vào cài đặt workspace để lấy liên kết mới. Bot không lộ thông tin gì.

**Lệnh của bot** (đăng ký bằng `setMyCommands`, đọc dữ liệu đã lưu, không gọi trường):

| Lệnh | Trả lời |
|---|---|
| `/today` | Lịch học hôm nay (giờ, môn, phòng, cơ sở) |
| `/week` | Lịch học và lịch thi 7 ngày tới, theo từng ngày |
| `/exams` | Các lịch thi sắp tới |
| `/grades` | Điểm mới nhất của học kỳ gần nhất, điểm TBTL. Tôn trọng tùy chọn ẩn điểm. |
| `/settings` | Liên kết mở trang cài đặt thông báo |
| `/stop` | Ngắt liên kết và dừng gửi tin |

**Nút trong tin:** "Mở workspace" (liên kết tới đúng màn hình, khi có `APP_PUBLIC_URL`), "Đã xem" (callback đánh dấu đã đọc trong hộp thông báo), "Tắt loại này" (callback tắt loại thông báo cho kênh Telegram).

## 4. Kiến trúc

```
Nguồn sự kiện                         Lõi thông báo                           Kênh
─────────────────────────             ──────────────────────────────          ─────────────────────
Đồng bộ ngầm (điểm, thi, TKB)  ─┐     notify(userId, event)                   Hộp thông báo (DB)
  → so sánh dữ liệu cũ / mới    ├──▶   • chống trùng (dedupeKey)         ──▶  Telegram (hàng đợi gửi)
Bộ nhắc theo giờ (ca học, thi) ─┤     • tùy chọn người dùng (loại × kênh)
Sự kiện hệ thống (phiên hết hạn)┘     • giờ yên lặng, gộp tin
                                                                           Telegram → workspace:
                                                                           /start, /stop, lệnh, callback
```

### 4.1 Dữ liệu (Prisma, chỉ thêm bảng)

| Model | Trường chính | Ghi chú |
|---|---|---|
| `Notification` | `userId`, `category` (GRADE / EXAM / TIMETABLE / SYSTEM), `type` (mã trường hợp ở mục 5), `severity` (low / normal / high), `title`, `body`, `link`, `dataJson`, `dedupeKey` (@@unique cùng `userId`), `readAt`, `createdAt` | Hộp thông báo. Thay cho `AcademicSyncNotification`: chép dữ liệu cũ sang rồi để bảng cũ chỉ đọc. |
| `NotificationDelivery` | `notificationId`, `channel` (TELEGRAM), `status` (PENDING / SENT / FAILED / SKIPPED), `attempts`, `nextAttemptAt`, `lastError`, `sentAt`, `providerMessageId` | Hàng đợi gửi ra ngoài, có thử lại. |
| `NotificationPreference` | `userId`, `type`, `inApp`, `telegram`, `leadMinutes?` | Bật/tắt từng loại theo từng kênh; chưa có dòng thì dùng mặc định ở mục 5. |
| `NotificationSettings` | `userId`, `quietStart` / `quietEnd` (mặc định 22:00–06:30), `hideScores` (ẩn số điểm trên Telegram), `morningDigestAt`, `silentLowPriority` (tin mức thấp gửi không chuông) | |
| `TelegramLink` | `userId` @unique, `chatId` (mã hóa như mật khẩu SSO), `username`, `firstName`, `linkedAt`, `status` (ACTIVE / REVOKED / BLOCKED) | Mỗi người một chat riêng tư; không hỗ trợ nhóm. |
| `TelegramLinkCode` | `code` @unique (lưu bản băm), `userId`, `expiresAt`, `usedAt` | |
| `JobRun` | `job`, `userId?`, `startedAt`, `finishedAt`, `status`, `error` | Theo dõi đồng bộ ngầm, dùng để lùi thời gian thử lại khi lỗi. |

### 4.2 Đồng bộ ngầm, nhắc lịch, nhận cập nhật Telegram

- **Bộ lập lịch** chạy trong tiến trình qua `instrumentation.ts` của Next.js. Dùng **khóa Postgres** (`pg_try_advisory_lock`) để chỉ một tiến trình chạy, kể cả khi dev server tự khởi động lại.
  - Phương án thay thế: route `POST /api/jobs/tick` có secret, gọi từ cron bên ngoài.
- **Nhịp đồng bộ** cho mỗi người dùng có bật thông báo và có phiên myBK / SSO tự động:
  - **Bảng điểm**: 60 phút; mùa có điểm (sau lịch thi cuối kỳ) là 30 phút.
  - **Lịch thi**: 6 giờ; 2 giờ trong 2 tuần trước kỳ thi.
  - **TKB**: 12 giờ; 3 giờ trong 2 tuần đầu học kỳ.
  - Có ngẫu nhiên lệch giờ giữa các người dùng; lỗi thì lùi dần thời gian thử lại; tôn trọng giới hạn GET hiện có.
- **Bộ nhắc** chạy mỗi phút, đọc TKB và lịch thi đã lưu (không gọi trường), sinh nhắc giờ học / giờ thi theo mục 5.
- **Bộ gửi Telegram** đọc `NotificationDelivery` đến hạn:
  - gửi tuần tự, tối đa 1 tin/giây mỗi chat và dưới 25 tin/giây toàn bot;
  - lỗi 429 thì chờ đúng `retry_after`.
- **Nhận cập nhật Telegram** (`TELEGRAM_MODE`):
  - `polling`: vòng `getUpdates` (timeout 30 giây) trong bộ lập lịch. Dùng mặc định khi chạy trên máy cá nhân.
  - `webhook`: `POST /api/telegram/webhook`, kiểm header secret. Dùng khi có HTTPS công khai.
- `notify()` không bao giờ chặn đồng bộ: chỉ ghi `Notification` và `NotificationDelivery` vào DB.

### 4.3 Phát hiện thay đổi (bổ sung)

- **Lịch thi**: so sánh theo khóa (`examId` | `subjectCode + examType + semester`) trên các trường ngày, giờ, phòng, cơ sở, số thứ tự, ghi chú. Ra ba trường hợp: thêm / đổi (liệt kê trường đổi, cũ → mới) / mất.
- **TKB**: so sánh theo khóa (`subjectCode + classGroup + thứ + tiết bắt đầu`) trên phòng, tiết, tuần học, giảng viên. Ra: thêm / đổi / mất môn, và "TKB học kỳ mới đã có".
- **Điểm**: tách loại sự kiện chi tiết hơn (mục 5) từ phần so sánh đã có; thêm so sánh điểm TBTL / xếp loại giữa hai lần đồng bộ.
- Lần nhập đầu và lần đồng bộ đầu sau khi kết nối lại: **không thông báo**, chỉ lấy làm mốc.

## 5. Các trường hợp thông báo

Mức: **C** = cao (gửi cả trong giờ yên lặng nếu sát giờ), **T** = thường, **Th** = thấp (gửi không chuông nếu bật `silentLowPriority`). Kênh mặc định: ✓ bật, – tắt (người dùng đổi được).

### 5.1 Điểm số

| Mã | Khi nào | Nội dung Telegram (ví dụ) | Trong app | Telegram | Mức |
|---|---|---|---|---|---|
| G1 | Môn có **điểm tổng kết** lần đầu | Tên môn, tín chỉ, học kỳ, từng cột điểm thành phần, điểm tổng kết; môn F / vắng thi có thêm dòng cần học lại | ✓ | ✓ | T |
| G5 | **Đủ điểm cả học kỳ** | Bảng điểm mọi môn, GPA học kỳ, điểm TBTL và xếp loại | ✓ | ✓ | T |

- **Rút gọn ngày 25/12/2026 theo yêu cầu**: bỏ G2 (điểm thay đổi), G3 (điểm thành phần), G4 (trượt môn, nhập vào G1), G6 (đổi xếp loại). Các ghi chú về G2, G3, G4, G6 ở mục 7 là lịch sử.
- Mỗi môn một tin riêng, không gộp.
- Khi bật `hideScores`, tin Telegram chỉ báo "Đã có điểm tổng kết CO3001".

### 5.2 Lịch thi

| Mã | Khi nào | Nội dung Telegram (ví dụ) | Trong app | Telegram | Mức |
|---|---|---|---|---|---|
| E1 | **Có lịch thi mới** (môn mới xuất hiện / lịch thi học kỳ mới công bố) | "📅 Lịch thi CK CO3001: 08:00 Thứ 5 15/01, H6-301, CS2." | ✓ | ✓ | T |
| E2 | **Lịch thi đổi**: ngày, giờ, phòng, cơ sở | "⚠️ Đổi lịch thi CO3001: phòng H6-301 → H6-405." | ✓ | ✓ | C |
| E3 | **Lịch thi bị hủy / biến mất** | "Lịch thi CO3001 không còn trên myBK, kiểm tra lại." | ✓ | ✓ | C |
| E4 | **Nhắc thi trước 1 ngày** (20:00 hôm trước) | "Mai thi CO3001 lúc 08:00, H6-301, CS2, STT 23." | ✓ | ✓ | T |
| E5 | **Nhắc thi trước 2 giờ** (thời gian chỉnh được) | "2 giờ nữa thi CO3001, H6-301." | – | ✓ | C |
| E6 | **Trùng giờ thi** giữa hai môn | "⚠️ CO3001 và CO3005 cùng thi 08:00 15/01." | ✓ | ✓ | C |

### 5.3 Thời khóa biểu

| Mã | Khi nào | Nội dung Telegram (ví dụ) | Trong app | Telegram | Mức |
|---|---|---|---|---|---|
| T1 | **TKB học kỳ mới** đã có | "TKB HK2 26-27 đã có: 6 môn, 18 tín chỉ." | ✓ | ✓ | T |
| T2 | **Buổi học đổi**: phòng, tiết, tuần học, giảng viên | "⚠️ CO3001 Thứ 3: phòng H1-201 → H1-305 từ tuần 12." | ✓ | ✓ | C |
| T3 | **Thêm / hủy môn** trong TKB | "CO3005 không còn trong TKB HK2." | ✓ | ✓ | T |
| T4 | **Tóm tắt buổi sáng** (06:30, ngày có lịch) | "Hôm nay: 07:00 CO3001 H1-201 · 13:00 CO3005 B4-302." | – | ✓ | Th |
| T5 | **Nhắc trước giờ học 30 phút** (theo PLAN.md; thời gian chỉnh được) | "30 phút nữa: CO3001, H1-201, CS1." | – | ✓ | T |
| T6 | **Tóm tắt tuần** (Chủ nhật 20:00) | "Tuần 12: 14 ca học, 1 lịch thi (CO3001 Thứ 5)." | ✓ | ✓ | Th |

Telegram không giới hạn số tin, nên nhắc trước giờ học (T5) và tóm tắt tuần (T6) bật mặc định đúng như PLAN.md ban đầu. Ở phương án Zalo, hai mục này phải tắt để giữ hạn mức.

### 5.4 Hệ thống

| Mã | Khi nào | Trong app | Telegram | Mức |
|---|---|---|---|---|
| S1 | **Phiên myBK hết hạn**, đồng bộ ngầm dừng (cần đăng nhập lại) | ✓ | ✓ | C |
| S2 | Liên kết / ngắt liên kết Telegram thành công | ✓ | ✓ | Th |
| S3 | Telegram báo bot bị chặn / chat không còn (403 / 400) ⇒ tự ngắt liên kết | ✓ | – | T |
| S4 | Đồng bộ ngầm lỗi liên tục quá 24 giờ | ✓ | – | T |

**Để sau, cùng lõi thông báo:** email quan trọng (Gmail), mốc đồ án / lịch bảo vệ, hạn công việc.

### 5.5 Quy tắc chung

- **Chống trùng**: `dedupeKey` = loại + đối tượng + giá trị. Ví dụ `G1:20261:CO3001:8.7`; `E4:<examId>:<ngày>`. Không gửi lại khi đồng bộ lặp.
- **Gộp**: các sự kiện cùng loại trong một lần đồng bộ thành một thông báo; nhắc giờ học trong 30 phút thành một tin.
- **Giờ yên lặng** (mặc định 22:00–06:30): tin mức Th/T chờ đến hết giờ yên lặng. Tin mức C vẫn gửi nếu liên quan đến sự kiện trong 12 giờ tới, ngược lại cũng chờ.
- **Thử lại**: lỗi mạng hoặc 5xx thì thử lại 3 lần (1 phút, 5 phút, 30 phút); lỗi 429 chờ đúng `retry_after`.
  - Lỗi 403 / 400 "chat not found" ⇒ `TelegramLink.status = BLOCKED`, dừng gửi, báo trong app (S3).
- **Định dạng**: `parse_mode = HTML`, luôn escape `<`, `>`, `&` trong tên môn và ghi chú; dưới 4096 ký tự (dài hơn thì cắt và thêm nút "Mở workspace").
- **Quyền riêng tư**:
  - Tin chỉ chứa thông tin cần thiết, không có MSSV / token.
  - Lưu `chatId` mã hóa; lưu mã liên kết dạng băm.
  - Lần liên kết đầu có câu đồng ý nhận tin.
  - Ngắt liên kết thì xóa `chatId`.
  - Bot chỉ trả lời chat riêng tư (bỏ qua nhóm / kênh).

## 6. Giao diện

- **Chuông thông báo** trên thanh điều hướng (dock) và đầu trang, có huy hiệu số chưa đọc. Bấm vào mở bảng 10 thông báo gần nhất, nhóm theo ngày, gồm icon loại, tiêu đề, nội dung ngắn và thời gian; có nút "Đánh dấu đã đọc hết".
- **Trang `/notifications`**: lọc theo loại (Điểm / Lịch thi / TKB / Hệ thống) và trạng thái (chưa đọc); bấm một thông báo thì mở đúng nơi (môn trong bảng điểm, lịch thi, buổi học); xóa / đánh dấu đã đọc.
- **Cài đặt › Thông báo**:
  - thẻ **Kết nối Telegram**: trạng thái (đã kết nối với @username), nút "Kết nối" (mở deep link và hiện QR), gửi thử, ngắt kết nối;
  - **bảng tùy chọn** loại × kênh (Trong app / Telegram), cùng thời gian nhắc (thi, giờ học);
  - giờ yên lặng, giờ tóm tắt buổi sáng, ẩn số điểm trên Telegram, gửi tin mức thấp không chuông.
- Theo quy ước giao diện: dùng "Điểm TBTL" và "Tín chỉ"; ô nhập không điền sẵn mà dùng placeholder "Ví dụ: …"; trường bắt buộc có `*`.

## 7. API

| Route | Việc |
|---|---|
| `GET /api/notifications?cursor&category&unread` | Danh sách thông báo, có phân trang |
| `GET /api/notifications/unread-count` | Số chưa đọc (cho chuông; làm mới mỗi 60 giây khi tab đang mở) |
| `PATCH /api/notifications/[id]` · `POST /api/notifications/read-all` · `DELETE /api/notifications/[id]` | Đánh dấu đã đọc / xóa |
| `GET / PUT /api/notifications/preferences` | Tùy chọn loại × kênh và cài đặt chung |
| `POST /api/telegram/link` · `DELETE /api/telegram/link` · `POST /api/telegram/test` | Tạo deep link liên kết, ngắt liên kết, gửi thử |
| `POST /api/telegram/webhook` | Chỉ ở chế độ webhook: nhận cập nhật. Kiểm `X-Telegram-Bot-Api-Secret-Token` (so sánh thời gian hằng); không cần phiên đăng nhập |
| `POST /api/jobs/tick` (tùy chọn) | Cron bên ngoài gọi, có secret |

Biến môi trường mới: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_MODE` (`polling` | `webhook`), `TELEGRAM_WEBHOOK_SECRET`, `APP_PUBLIC_URL` (không bắt buộc; dùng cho nút "Mở workspace" và webhook). Token không được ghi log.

## 8. Lộ trình

- [x] **N0 Chuẩn bị bot** (xong 29/11/2026):
  - Biến môi trường mẫu trong `.env.example` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_MODE`, `TELEGRAM_WEBHOOK_SECRET`, `APP_PUBLIC_URL`).
  - Script thử `scripts/telegram-n0.mjs` (`me` | `setup` | `link` | `send` | `callback` | `limits` | `forget`): không cần thư viện, không in token, chat_id chỉ in dạng rút gọn.
  - Bot **@mtworkspace_notification_bot** do người dùng tạo bằng @BotFather; token nằm trong `.env`.
  - **Kết quả thử thật**:
    - `me`: token hợp lệ, chưa đặt webhook ⇒ dùng polling được.
    - `setup`: đặt được danh sách lệnh và mô tả bot.
    - `link`: deep link `?start=<mã 32 ký tự>` hoạt động. Bot nhận `/start <mã>` qua `getUpdates`, khớp mã, lưu chat và gửi tin xác nhận.
    - `send`: tin HTML hiển thị đúng (in đậm / nghiêng, escape `<C++> &`, 2 nút inline); tin `disable_notification` đến mà không có chuông. Người dùng đã xác nhận.
    - `callback`: nhận `callback_query` (`n0:read`) và trả lời bằng `answerCallbackQuery`. Lần chờ đầu hết 2 phút trước khi người dùng bấm, lần sau nhận được.
    - `limits`: gửi 5 tin liên tiếp vào cùng một chat đều ok (450–1400 ms mỗi tin), không gặp 429.
  - **Ghi chú cho N4**:
    - Bot đang có `can_join_groups = true`. Nên tắt trong @BotFather (`/setjoingroups` → Disable); code cũng bỏ qua chat không phải private.
    - Nút "Mở workspace" chỉ hiện khi có `APP_PUBLIC_URL` dạng https.
    - `callback_query` chưa xử lý vẫn được giữ chờ, nên bộ polling chạy liên tục sẽ không bỏ sót lượt bấm.
- [x] **N1 Lõi và hộp thông báo** (xong 29/11/2026):
  - **DB** (chỉ thêm bảng): `Notification` (unique `userId + dedupeKey`, cờ `inApp`), `NotificationDelivery` (để sẵn cho N4), `NotificationPreference`, `NotificationSettings`. Không cần chép dữ liệu: `AcademicSyncNotification` đang trống; bảng giữ lại nhưng không ghi nữa.
  - **Lõi** `src/lib/notifications/`:
    - `types.ts`: danh mục G1–G6, E1–E6, T1–T6, S1–S4 với mức ưu tiên và kênh mặc định.
    - `notify.ts`:
      - `notify` / `notifyMany`: chống trùng bằng `createMany skipDuplicates`, không sinh lỗi hay log; theo tùy chọn; không bao giờ ném lỗi ra nơi gọi.
      - Tắt cả hai kênh thì không tạo. Chỉ bật Telegram thì vẫn lưu nhưng ẩn khỏi hộp thông báo.
      - Danh sách phân trang theo con trỏ, đếm chưa đọc, đánh dấu đọc / đọc hết, xóa, đọc / ghi tùy chọn có kiểm tra dữ liệu.
    - `grade-events.ts`: so sánh trước / sau của một môn để ra G1 (có điểm lần đầu), G2 (điểm đổi), G3 (điểm thành phần đổi, liệt kê thành phần), G4 (F / vắng thi).
  - **Nối đồng bộ bảng điểm**: `saveAndSyncMyBkTranscript` gọi `gradeEvents` + `notifyMany` thay cho việc ghi `AcademicSyncNotification`. Lần nhập đầu vẫn không thông báo.
  - **API**:
    - `GET /api/notifications` (`cursor`, `category`, `unread`, `limit`), `GET /api/notifications/unread-count`;
    - `PATCH` / `DELETE /api/notifications/[id]`, `POST /api/notifications/read-all`;
    - `GET` / `PUT /api/notifications/preferences`.
  - **Giao diện**:
    - **Chuông** trên header: số chưa đọc làm mới mỗi 60 giây và khi quay lại tab; bảng 10 thông báo gần nhất, "Đọc hết", liên kết cài đặt, "Xem tất cả".
    - **Trang `/notifications`**: lọc theo loại / chưa đọc, nhóm theo ngày, đánh dấu đọc / chưa đọc, xóa, tải thêm.
    - **Trang `/settings/notifications`**: công tắc loại × kênh (Trong app / Telegram), số phút nhắc cho E5 / T5, giờ yên lặng, giờ tóm tắt buổi sáng, ẩn số điểm, gửi không chuông; lưu ngay khi đổi.
    - Thẻ Telegram ghi "Chưa kết nối" (liên kết ở N4).
  - **Kiểm tra**:
    - script với người dùng giả (đã dọn): phân loại G1–G4, chống trùng, tắt kênh, ẩn khỏi hộp thông báo, phân trang, đọc / đọc hết, người khác không xóa được, giờ sai bị từ chối;
    - API trả 401 và trang chuyển về đăng nhập khi chưa đăng nhập;
    - tsc sạch. **Chưa kiểm tra giao diện trên trình duyệt.**
- [x] **N2 Phát hiện thay đổi** (xong 25/12/2026), trong `src/lib/notifications/`:
  - `exam-events.ts` (E1, E2, E3, E6), `timetable-events.ts` (T1, T2, T3), `term-events.ts` (G5, G6): hàm thuần. `sync-notices.ts` nối với đồng bộ, không bao giờ ném lỗi ra ngoài.
  - Ghép hàng theo id trước, rồi theo khóa tự nhiên, vì myBK có thể cấp id mới cho cùng một buổi (`pair-rows.ts`).
  - E3 và "bỏ môn" chỉ báo khi hàng bị xóa thật khỏi CSDL (vắng ít nhất 3 lần đồng bộ và 24 giờ), nên báo chậm khoảng một ngày. Đổi lại, myBK trả thiếu dữ liệu không gây báo nhầm.
  - Không báo ca thi đã qua, tuần học đã qua, học kỳ đã xong.
  - **Mốc so sánh** (`notice-state.ts`, lưu trong `MyBkCache`): lần đầu, lần đầu sau khi kết nối lại và khi xem học kỳ cũ thì chỉ lấy mốc. Bản cập nhật này cũng cần một lần đồng bộ để lấy mốc.
  - **G5** căn cứ môn có tín chỉ trong TKB đã lưu của học kỳ, vì bảng điểm myBK chỉ có môn đã nhập điểm. Học kỳ không có TKB lưu lại thì không báo G5.
  - **G6** dùng đúng điểm TBTL mà trang Kết quả học tập hiển thị. Nếu chỉ có số chính thức một chữ số thập phân nằm sát ranh giới thì chưa báo, chờ đến khi chắc bậc.
  - Sự kiện cùng loại trong một lần đồng bộ gộp thành một tin (`merge.ts`), áp dụng cả cho G1–G4.
- [x] **N3 Đồng bộ ngầm và bộ nhắc** (xong 25/12/2026), trong `src/lib/jobs/`:
  - `lease.ts` (khóa một tiến trình, dùng chung với bộ chạy Telegram), `scheduler.ts`, `cadence.ts` (nhịp theo mùa), `sync.ts`, `remind.ts`; thêm bảng `JobRun` (giữ 30 ngày, chỉ lưu mã lỗi).
  - Đồng bộ ngầm chỉ chạy cho tài khoản bật "Đồng bộ nền", tuần tự từng người, bỏ qua loại mà người dùng tắt hết thông báo, và tính cả lần người dùng tự mở trang. TKB lấy thêm học kỳ kế tiếp để báo T1 sớm.
  - Lỗi: lùi 15, 30, 60 phút… tối đa 6 giờ; các việc khác của người đó nghỉ 10 phút. Có S1 và S4.
  - Nhắc E4 / E5 / T4 / T5 / T6 chạy đầu mỗi phút từ dữ liệu đã lưu, cho cả tài khoản không bật "Đồng bộ nền". Máy chủ tắt ít phút vẫn nhắc bù; tin đã qua giờ sự kiện thì không gửi.
  - Giờ yên lặng: tin mức C về sự kiện trong 12 giờ tới vẫn gửi.
  - Đặt `BACKGROUND_JOBS=off` để tắt ở một máy.
- [x] **N4 Kênh Telegram** (xong 25/12/2026):
  - [x] **Đợt 1: liên kết và gửi tin**
    - **DB** (chỉ thêm bảng): `TelegramLink`, `TelegramLinkCode`, `WorkerLease`.
    - `src/lib/telegram/`: `api.ts` (gọi Bot API), `link.ts` (mã liên kết, liên kết / ngắt / bị chặn), `message.ts` (mẫu tin, giờ yên lặng), `sender.ts` (hàng đợi, thử lại, 429 / 403), `bot.ts` (`/start`, `/stop`), `worker.ts` (bộ chạy nền, khởi động từ `src/instrumentation.ts`).
    - Khóa một tiến trình dùng bảng `WorkerLease` (thuê 30 giây, gia hạn mỗi 10 giây) thay cho `pg_try_advisory_lock`: khóa advisory gắn với một kết nối, không hợp với pool của Prisma. Sau khi server tắt đột ngột, tiến trình mới chờ tối đa khoảng 40 giây mới nhận việc.
    - Đã áp dụng giờ yên lặng, ẩn số điểm, gửi không chuông. Ngoại lệ cho tin mức C sát giờ đã làm ở N3.
    - Tin chỉ chọn kênh Telegram mà chưa liên kết hoặc gửi hỏng thì hiện lại trong hộp thông báo.
    - Giao diện: thẻ Telegram ở Cài đặt › Thông báo (kết nối, gửi thử, ngắt) và ở trang Kết nối.
  - [x] **Đợt 2** (25/12/2026):
    - Nút "Đã xem" và "Tắt loại này" (bấm xong đổi thành "Bật lại loại này"). Chỉ tác động thông báo của người đang liên kết với chat. Tắt loại nào thì tin cùng loại đang chờ gửi cũng bị bỏ và hiện trong app.
    - Lệnh `/today` `/week` `/exams` `/grades` `/settings` (`telegram/replies.ts`): chỉ đọc dữ liệu đã lưu; `/grades` tôn trọng "Ẩn số điểm".
    - Webhook `POST /api/telegram/webhook`: cần `APP_PUBLIC_URL` https và `TELEGRAM_WEBHOOK_SECRET` 16–256 ký tự; ngoài chế độ webhook trả 404. Bộ chạy nền tự `setWebhook`; quay về polling thì tự `deleteWebhook`.
    - Mã QR vẽ ngay trên trình duyệt (thư viện `uqr`), ẩn ở màn hình hẹp.
    - Đã thử với bot giả ở cả hai chế độ; chưa thử nút, lệnh và webhook với Telegram thật.
- [x] **N5 Tùy chọn** (xong 25/12/2026): trang cài đặt thông báo, giờ yên lặng, tóm tắt buổi sáng / tuần, ẩn số điểm, gửi không chuông, gửi thử. Phần lớn làm trong N1, N3, N4; đợt cuối thêm:
  - Công tắc tắt hẳn giờ yên lặng (lưu là giờ bắt đầu = kết thúc). Báo trước khi giờ tóm tắt buổi sáng nằm trong giờ yên lặng. Logic dùng chung ở `notifications/quiet.ts`.
  - Đổi giờ yên lặng thì tin đang hoãn được xét lại ngay; tắt một loại trên Telegram ở trang cài đặt thì tin đang chờ của loại đó cũng bị bỏ.
  - Trang cài đặt chỉ gửi phần thay đổi và tự cập nhật khi quay lại tab, nên không ghi đè lựa chọn vừa đổi bằng nút trong bot. Ô giờ chỉ lưu khi gõ xong.
  - Đã kiểm tra trên trình duyệt (sáng / tối, 1280 và 375 px) với người dùng giả.
- [ ] **N6 Hoàn thiện**: kiểm thử đầu cuối, xử lý khi bot bị chặn / Telegram lỗi, cập nhật PLAN.md.

## 9. Kiểm tra

- **Phát hiện thay đổi**: dùng hai ảnh chụp dữ liệu thật đã lưu (chỉ đọc), sửa một bản trong bộ nhớ (đổi phòng thi, thêm điểm, bỏ một môn TKB). Kết quả phải ra đúng loại sự kiện và đúng `dedupeKey`; chạy lại thì không sinh thêm thông báo.
- **Bộ nhắc**: giả lập thời gian, kiểm E4 / E5 / T4–T6 sinh đúng một lần, đúng giờ, có tôn trọng giờ yên lặng.
- **Telegram**:
  - bot thử, gửi đến tài khoản của người phát triển;
  - luồng deep link: mã đúng / hết hạn / dùng lại / sai / không có mã;
  - `/stop`; chặn bot rồi gửi (phải nhận 403 ⇒ BLOCKED);
  - webhook từ chối khi sai secret;
  - gửi dồn nhiều tin xem có giữ giới hạn tốc độ;
  - escape HTML với tên môn có ký tự đặc biệt.
- **Giao diện**: chuông, trang thông báo, cài đặt; xem cả sáng / tối và màn hình 375px.
- Ràng buộc giữ nguyên:
  - chỉ GET hệ thống trường;
  - không in token / cookie / dữ liệu thô của trường;
  - không chạy `next build` khi dev server đang chạy.

## 10. Rủi ro và câu hỏi mở

1. **Người dùng phải có Telegram** và bấm Start một lần; ở Việt Nam ít phổ biến hơn Zalo. Người không dùng Telegram vẫn có hộp thông báo trong workspace.
2. **Môi trường chạy thật**: chế độ polling chạy được ở mọi nơi, kể cả máy cá nhân. Webhook cần HTTPS công khai. Nút "Mở workspace" chỉ hiện khi có `APP_PUBLIC_URL`.
3. **Đồng bộ ngầm cần phiên myBK còn hiệu lực**, tức phải bật lưu mật khẩu SSO (đã có, tùy chọn). Không bật thì chỉ thông báo khi người dùng mở workspace.
4. **Tải lên hệ thống trường**: nhịp ở mục 4.2 chỉ là GET và thưa hơn thao tác tay, nhưng cần lệch giờ giữa người dùng và dừng khi lỗi liên tục.
5. **Polling chạy trong tiến trình Next.js**: khi chạy nhiều tiến trình, chỉ tiến trình giữ khóa Postgres được gọi `getUpdates` (Telegram báo lỗi 409 nếu hai nơi cùng gọi, hoặc nếu đang đặt webhook).
6. Bot token là bí mật: lộ thì thu hồi bằng @BotFather (`/revoke`) và cập nhật biến môi trường.

## 11. Đã cân nhắc: Zalo

Tìm hiểu ngày 29/11/2026, đã thay bằng Telegram:
- **Zalo Bot Platform** (bot.zapps.me): miễn phí, nhưng gói Basic giới hạn 50 người dùng mỗi bot và 3.000 tin mỗi tháng. Tài liệu không xác nhận bot được nhắn chủ động cho người dùng (chỉ mô tả luồng trả lời), và webhook bắt buộc HTTPS công khai.
- **Zalo OA**: tin tư vấn chỉ miễn phí trong 48 giờ sau khi người dùng tương tác.
- **ZNS**: cần OA doanh nghiệp xác thực, mẫu tin được duyệt, tính phí từng tin.

Có thể thêm Zalo làm kênh thứ hai sau này: cột `channel` trong `NotificationDelivery` và tùy chọn loại × kênh đã chừa sẵn.
