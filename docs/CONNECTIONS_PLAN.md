# Đăng nhập chung và Trung tâm kết nối tài khoản

> Trạng thái: **đang triển khai** (P0–P7 xong). Tick `[ ]` khi xong từng việc.

## 1. Hiện trạng (đã khảo sát mã nguồn)

| Thành phần | Lưu ở | Gắn người dùng | Giao diện |
|---|---|---|---|
| Google (đăng nhập, Gmail, Calendar) | `GoogleAccount` (token, `scope`, `accountType` PERSONAL/HCMUT, `isPrimary`) | Có (`userId`) | `src/components/auth/account-menu.tsx` |
| myBK qua SSO HCMUT | `MyBkAccount` (khóa `studentId`, `encryptedPassword`, `jwtToken`) | **Không** | `src/components/mybk/mybk-connect-modal.tsx`, mở riêng ở từng trang |
| Hệ thống đồ án | `ProjectCseConnection` (khóa `userId`, `authState`, `authFailCount`) | Có | Chỉ có nút "Đăng nhập Google" ở `/thesis` |

### Lỗ hổng và lỗi logic phải sửa (quan trọng với nhiều người dùng)

| # | Vấn đề | Vị trí |
|---|---|---|
| 1 | API `/api/mybk/*`, `/api/exams/*`, `/api/timetable/*` không kiểm tra phiên | các route tương ứng |
| 2 | Tra tài khoản myBK **toàn cục** (`findFirst({ orderBy: { updatedAt: "desc" } })`): người dùng A sẽ thấy dữ liệu của người kết nối gần nhất | `src/lib/mybk.ts` (~dòng 1352, 1364, 1420) và các `mybk-*.ts` |
| 3 | Cache JSON dùng chung cho mọi người dùng (`.mybk-*-cache.json` ở thư mục dự án) | `src/lib/mybk.ts`, `mybk-timetable.ts`, `mybk-exams.ts`, `mybk-curriculum.ts` |
| 4 | Liên kết tài khoản Google: `upsert` theo `googleSub` gán `userId` mới → **chiếm được tài khoản Google đã thuộc người khác** | `src/app/api/auth/google/callback/route.ts` |
| 5 | OAuth `state` chỉ là chuỗi `login`/`link`, không có nonce chống giả mạo; không có đường quay lại trang cũ | `buildGoogleAuthUrl` trong `src/lib/google-auth.ts` |
| 6 | Phiên `mt_session` không có hạn; khóa ký và khóa mã hóa mật khẩu dùng chuỗi mặc định công khai khi thiếu `SESSION_SECRET` | `src/lib/google-auth.ts`, `encryptCredential` trong `src/lib/mybk.ts` |
| 7 | Gỡ được cả tài khoản Google duy nhất / đang đăng nhập | `DELETE /api/user/me` |
| 8 | Hai nghĩa "chưa đăng nhập" dùng chung mã `NOT_CONNECTED` | `src/lib/thesis/errors.ts`, `src/lib/api-error.ts` |
| 9 | 6 chỗ tự gọi `/api/auth/google?mode=…`, mỗi trang tự dựng `ConnectPrompt` | mail, widget Gmail, 2 modal lịch, thesis, account-menu |
| 10 | Mọi quyền Google (`gmail.modify`, `calendar.events`) xin ngay lúc đăng nhập, luôn `prompt=consent` | `GOOGLE_SCOPES` |

## 2. Nguyên tắc thiết kế

### 2.1 Mã lỗi thống nhất (server và client)

| Mã | Nghĩa | UI phản ứng |
|---|---|---|
| `UNAUTHENTICATED` | Không có / hết phiên workspace | Chuyển `/login?next=<đường dẫn hiện tại>` (một lần, có chống lặp) |
| `NOT_CONNECTED` | Đã vào workspace nhưng chưa nối dịch vụ X | `ConnectionGate` của X tại chỗ |
| `MISSING_SCOPE` | Đã nối Google nhưng thiếu quyền (Gmail / Lịch) | Nút "Cấp quyền …" |
| `NEEDS_REAUTH` | Phiên dịch vụ X hỏng, cần người dùng làm lại | Nút "Đăng nhập lại X" |
| `UPSTREAM` / `BACKOFF` | Dịch vụ bên kia tạm lỗi, hệ thống tự thử lại | Dải nhỏ "đang dùng dữ liệu đã lưu", **không bắt người dùng làm gì** |

### 2.2 Ba lớp hiển thị trạng thái
1. **Toàn cục:** chấm trạng thái trên avatar header = trạng thái xấu nhất trong các kết nối; bấm mở bảng nhanh.
2. **Tại chỗ:** `ConnectionGate` trong trang/widget, chỉ nêu đúng thứ trang đó cần.
3. **Trung tâm:** `/settings/connections` xem và quản lý tất cả.

Quy tắc chặn: **còn dữ liệu đã lưu thì hiện dữ liệu + dải nhỏ, không chặn**; chỉ khi chưa có dữ liệu mới thay vùng nội dung bằng `ConnectionGate` (giữ cách offline-first của `useMybkResource`).

### 2.3 Một trạng thái → một hành động chính

| Trạng thái | Biểu hiện | Hành động chính |
|---|---|---|
| Chưa kết nối | chấm xám | Kết nối |
| Đang kết nối | vòng quay | (khóa nút) |
| Đã kết nối | chấm xanh + "đồng bộ lúc …" | Làm mới (phụ: Gỡ) |
| Thiếu quyền | chấm vàng + danh sách quyền thiếu | Cấp quyền |
| Cần đăng nhập lại | chấm cam | Đăng nhập lại |
| Tạm lỗi | chấm xám nhạt + "tự thử lại lúc …" | Thử lại ngay (không bắt buộc) |

Cùng một bảng này dùng cho `ConnectionGate`, thẻ ở trung tâm và bảng nhanh ở header.

### 2.4 Danh tính và kết nối
- Đăng nhập bằng **bất kỳ** tài khoản Google đã liên kết đều vào cùng một người dùng.
- Tài khoản Google chưa liên kết khi **chưa đăng nhập** → tạo người dùng mới nếu qua chính sách đăng ký (mục 7.1).
- Tài khoản Google đã thuộc người khác khi đang **liên kết thêm** → từ chối "Tài khoản này đã liên kết với người dùng khác", **không chuyển chủ**.
- Không cho gỡ tài khoản Google duy nhất hoặc đang đăng nhập; gỡ tài khoản chính thì phải chọn tài khoản chính mới.
- **Đăng xuất** chỉ kết thúc phiên workspace, giữ kết nối. **Gỡ kết nối** xóa thông tin xác thực của dịch vụ đó. Giao diện ghi rõ.

### 2.5 Ba kiểu kết nối

| Kiểu | Dịch vụ | Cách làm trên UI |
|---|---|---|
| OAuth chuyển hướng | Google cá nhân, Google HCMUT, cấp thêm quyền Gmail/Lịch | Sang Google rồi quay lại **đúng trang cũ**; toast + làm mới. Trang có nháp đang soạn thì cảnh báo trước khi rời. |
| Nhập tại chỗ | myBK (SSO HCMUT) | Modal mang nhận diện HCMUT, **không rời trang**; lỗi phân biệt sai mật khẩu / SSO lỗi / cần xác thực thêm |
| Kế thừa | Hệ thống đồ án | Không có nút riêng; thẻ ghi "Dùng Google @hcmut.edu.vn ✓/✗", nếu ✗ thì hành động là "Liên kết Google HCMUT" |

## 3. Mô hình dữ liệu (chỉ thêm, không xóa bảng cũ)

Không tạo bảng thông tin xác thực chung (tránh đập vỡ code Gmail/Calendar/myBK đang chạy). Thay vào đó **mỗi bảng có cùng bộ cột trạng thái**, và lớp `src/lib/connections/` chuẩn hóa thành một danh sách.

```prisma
model User {
  // ... trường hiện có
  myBkAccount MyBkAccount?
}

model GoogleAccount {
  // ... trường hiện có
  authState     String    @default("OK")   // OK | NEEDS_REAUTH
  lastError     String?                     // chỉ mã lỗi
}

model MyBkAccount {
  // ... trường hiện có
  userId            String?  @unique        // mỗi người dùng tối đa một tài khoản myBK
  storePassword     Boolean  @default(false) // công tắc "Đồng bộ nền"
  credentialVersion Int      @default(1)     // 2 = mã hóa bằng CREDENTIAL_KEY
  authState         String   @default("OK") // OK | NEEDS_REAUTH | BACKOFF
  authFailCount     Int      @default(0)
  lastError         String?
  nextAttemptAt     DateTime?
  user              User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
}

model OAuthState {                // nonce chống giả mạo cho OAuth
  id        String   @id          // nonce ngẫu nhiên
  userId    String?               // có khi đang liên kết thêm
  purpose   String                // LOGIN | LINK | SCOPE
  nextPath  String?
  scopes    String?
  expiresAt DateTime
}
```

`ProjectCseConnection` giữ nguyên (đã có cột trạng thái). Bỏ hẳn các file `.mybk-*-cache.json`.

## 4. Lõi kết nối `src/lib/connections/`

```ts
type ProviderId = "GOOGLE" | "MYBK" | "PROJECT_CSE";
type ConnState = "NOT_CONNECTED" | "CONNECTED" | "MISSING_SCOPE" | "NEEDS_REAUTH" | "BACKOFF";

interface ConnectionView {
  provider: ProviderId;
  accountId?: string;          // GOOGLE có thể nhiều tài khoản
  label: string;               // email / MSSV
  state: ConnState;
  scopes?: string[];           // GOOGLE: "gmail", "calendar"
  requires?: ProviderId[];     // PROJECT_CSE cần GOOGLE (HCMUT)
  lastSyncedAt: string | null;
  retryAt?: string | null;
}
```

- `registry.ts`: mỗi provider có `list(userId)`, `disconnect(userId, accountId?)`.
- `errors.ts`: lớp `ConnError(code)` + `connErrorResponse()` theo bảng 2.1; `src/lib/thesis/errors.ts` và `src/lib/api-error.ts` chuyển sang dùng chung.
- `session.ts` (myBK): **cửa duy nhất lấy token myBK theo `userId`**, có khóa chống đăng nhập trùng (Map theo user), backoff 5 → 15 → 60 phút, tối đa 2 lần sai mật khẩu rồi `NEEDS_REAUTH` (gộp logic `ensureValidMyBkJwt` trong `src/lib/mybk.ts`, cùng mẫu với `getCseSession` trong `src/lib/thesis/cse-client.ts`).
- `require-user.ts`: `requireUser()` dùng trong mọi route handler (trả `UNAUTHENTICATED`), mở rộng `withUser` ở `src/lib/thesis/route-helpers.ts`.

## 5. API

| Route | Việc |
|---|---|
| `GET /api/connections` | Danh sách `ConnectionView[]` + `user` (thay cho phần lớn `/api/user/me`) |
| `DELETE /api/connections/google/[id]` | Gỡ một tài khoản Google (chặn tài khoản duy nhất/đang đăng nhập) |
| `POST /api/connections/google/primary` | Đổi tài khoản chính |
| `GET /api/auth/google?purpose=login\|link\|scope&next=…&scopes=gmail,calendar` | Tạo `OAuthState`, chuyển sang Google |
| `GET /api/auth/google/callback` | Kiểm tra nonce, xử lý 3 mục đích, chặn chiếm tài khoản, quay về `next` |
| `POST /api/connections/mybk` | Kết nối myBK (SSO hoặc token), nhận `storePassword` |
| `DELETE /api/connections/mybk` | Gỡ myBK |
| `POST /api/auth/logout` | Giữ nguyên (chỉ xóa phiên) |

Route cũ (`/api/mybk/connect`, `/api/user/me`) giữ làm lớp mỏng gọi vào lõi cho tới khi giao diện chuyển xong.

## 6. Giao diện

### 6.1 Trang đăng nhập `/login`
- Cổng: `src/middleware.ts` chặn mọi trang và API trừ `/login`, `/api/auth/*`, `/_next/*`, `/brand/*`, file tĩnh. Chưa có phiên → trang chuyển `/login?next=…`, API trả 401 `UNAUTHENTICATED`. Đã có phiên mà vào `/login` → về `next` hoặc `/`.
- Middleware chạy edge: xác minh chữ ký phiên bằng Web Crypto (HMAC-SHA256, cùng định dạng `payload.signature` hiện tại) và kiểm tra hạn; route handler vẫn kiểm tra lại (`requireUser`).
- `next` chỉ nhận đường dẫn nội bộ bắt đầu bằng `/` (không `//`, không có scheme).
- Bố cục: không dock/header; thẻ giữa màn hình gồm logo MTWorkspace (`public/brand/logo-full.svg`), một câu mô tả, nút chính **"Tiếp tục với Google HCMUT"** (`hd=hcmut.edu.vn`), nút phụ **"Dùng Google cá nhân"**, chú thích "Chỉ xin tên và email. Gmail, Lịch xin khi bạn bật." Không có ô mật khẩu.
- Trạng thái: chưa cấu hình `GOOGLE_CLIENT_ID`; email không qua chính sách đăng ký; người dùng hủy ở Google; lỗi callback; cơ sở dữ liệu tắt (báo lỗi hệ thống, không báo sai là chưa đăng nhập).
- `src/app/layout.tsx` không hiện dock/header/chip khi ở `/login` (tách route group `(auth)` và `(app)` hoặc kiểm tra pathname).

### 6.2 Nguồn sự thật phía client
- `ConnectionsProvider` (đặt trong layout app): gọi `/api/connections` một lần, làm mới khi sự kiện `mt-connections-changed` hoặc khi quay lại tab. Thay `mt-auth-updated`; `mt-mybk-updated` giữ cho dữ liệu, không dùng cho trạng thái.
- `useConnection(provider, { scope? })` → `{ state, label, connect(), reauth(), grant() }`.
- `useMybkResource` (`src/lib/use-mybk-resource.ts`): không gọi API khi provider chưa nối; gặp `NEEDS_REAUTH`/`UNAUTHENTICATED` thì đẩy trạng thái lên provider / chuyển trang đăng nhập.
- Trình xử lý `UNAUTHENTICATED` toàn cục: một lần chuyển trang duy nhất dù nhiều request cùng lỗi.

### 6.3 `ConnectionGate`
`<ConnectionGate provider="MYBK" variant="page|card" what="lịch thi">…</ConnectionGate>`: render con khi đã nối; nếu không, render khung theo bảng 2.3. Provider `MYBK` dùng khung mang nhận diện HCMUT (6.5). Thay `ConnectPrompt` tự dựng ở: `src/app/exams/page.tsx`, `src/app/timetable/page.tsx`, `src/app/academic-results/page.tsx`, `src/app/page.tsx`, `src/app/mail/page.tsx`, `src/components/dashboard/gmail-inbox-widget.tsx`, `src/app/thesis/page.tsx`, hai modal lịch Google.

### 6.4 Trung tâm `/settings/connections` và menu avatar
- Nhóm **Tài khoản đăng nhập**: các tài khoản Google (nhãn "Chính", HCMUT/Cá nhân, quyền đang cấp dạng chip Gmail/Lịch kèm nút cấp thêm), "Thêm tài khoản Google", đổi tài khoản chính.
- Nhóm **Dịch vụ của trường**: myBK (thẻ mang logo HCMUT, MSSV, đồng bộ lúc, công tắc Đồng bộ nền, Làm mới, Gỡ); Hệ thống đồ án (dòng phụ thuộc Google HCMUT).
- Nhóm **Thông báo**: Telegram… để "Sắp có".
- Nhóm **Phiên làm việc**: Đăng xuất (ghi "không xóa kết nối").
- Menu avatar (`account-menu.tsx` viết lại): tên + email, danh sách kết nối kèm chấm, "Quản lý kết nối", "Đăng xuất". Mục "Kết nối" thêm vào bảng lệnh Ctrl K (`src/components/layout/command-palette.tsx`).

### 6.5 Nhận diện myBK / HCMUT
- Token màu `--brand-hcmut` (lấy từ logo `public/brand/hcmut.png`, có biến thể sáng/tối) trong `src/app/globals.css` + `tailwind.config.ts`.
- `MyBkBrand` (`src/components/mybk/mybk-brand.tsx`): logo HCMUT + chữ "myBK · Đại học Bách Khoa".
- **Viết lại `MyBkConnectModal`** (`src/components/mybk/mybk-connect-modal.tsx`), dùng chung ở mọi màn dữ liệu myBK, header có `MyBkBrand`, các trạng thái:
  1. *Chưa kết nối:* ô BKNetID + mật khẩu; công tắc "Đồng bộ nền (lưu mật khẩu đã mã hóa)" mặc định tắt, kèm 1 dòng giải thích; "Dùng token trực tiếp" chuyển vào mục "Nâng cao" thu gọn.
  2. *Đang kết nối:* tiến trình 3 bước SSO → myBK → đồng bộ dữ liệu.
  3. *Đã kết nối:* MSSV, đồng bộ lúc, công tắc Đồng bộ nền, Làm mới, Ngắt kết nối (bấm hai lần).
  4. *Cần đăng nhập lại:* điền sẵn BKNetID, chỉ nhập mật khẩu.
  - Lỗi phân biệt: sai tài khoản/mật khẩu, SSO không phản hồi, cần xác thực bổ sung, MSSV đã thuộc người dùng khác.
  - Dùng ui kit hiện có (`Button`, `Modal`, `inputCls`) thay cho class viết tay.
- **`MyBkSourceStrip`**: dải chân "Nguồn: myBK · cập nhật hh:mm dd/mm" kèm logo nhỏ, thêm vào `course-detail-modal.tsx`, `curriculum-course-modal.tsx`, `exam-detail-modal.tsx`, `schedule-detail-modal.tsx`, và biến thể `StaleBanner` trên các trang myBK.

### 6.6 Sau lần đăng nhập đầu
Thẻ **"Hoàn tất thiết lập (x/3)"** trên Tổng quan, đóng được, tự ẩn khi đủ: (1) Đăng nhập Google ✓, (2) Kết nối myBK (mở modal tại chỗ), (3) Liên kết Google HCMUT (tự ✓ nếu đăng nhập bằng HCMUT; kéo theo hệ thống đồ án). Không ép người dùng làm hết; trang nào thiếu đã có `ConnectionGate`.

## 7. Nhiều người dùng: tách dữ liệu

### 7.1 Chính sách đăng ký
Biến `AUTH_ALLOWED_EMAILS` và `AUTH_ALLOWED_DOMAINS` (tùy chọn). Có giá trị thì chỉ tạo người dùng mới khi email khớp; để trống thì ai có Google cũng đăng ký được (môi trường phát triển). Người dùng đã tồn tại luôn đăng nhập được bằng tài khoản đã liên kết.

### 7.2 myBK theo người dùng
- Mọi truy vấn myBK đi qua `userId → MyBkAccount.studentId`; bỏ mọi `findFirst` toàn cục.
- **Nhận quyền tài khoản cũ:** dòng `MyBkAccount` hiện có `userId = null`. Người dùng nào kết nối thành công (SSO đăng nhập được hoặc JWT hợp lệ của đúng MSSV) thì được gán dòng đó, giữ nguyên dữ liệu điểm/lịch đã lưu. Không gán tự động cho ai.
- MSSV đã thuộc người dùng khác → từ chối, báo "MSSV này đã liên kết với tài khoản khác".
- Gỡ myBK: xóa thông tin xác thực, **giữ** dữ liệu học tập gắn MSSV nhưng bỏ `userId` (kết nối lại sẽ nhận lại) hoặc xóa hẳn khi người dùng chọn "Xóa cả dữ liệu".
- `AcademicSyncNotification` và các bảng học tập vẫn khóa theo `studentId`, truy cập luôn kiểm tra quyền qua `userId`.

### 7.3 Các phần đã đúng theo người dùng
`GoogleAccount`, Gmail, các bảng đồ án (`ThesisProject`, `Task`, `Note`, `ResourceLink` có `userId`), `ProjectCseConnection`.

## 8. Lộ trình

- [x] **P0 Bảo mật nền** (xong 28/11/2026):
  - [x] `requireUserId()` (`src/lib/auth/require-user.ts`) cho `/api/mybk/*`, `/api/exams/google-calendar`, `/api/timetable/google-calendar` (Gmail, `/api/user/me`, đồ án đã có kiểm tra từ trước); trả 401 `UNAUTHENTICATED`.
  - [x] Hai route Google Calendar dùng `getOwnedAccessToken(userId, accountId)`: không còn dùng được token Google của người khác qua `accountId`.
  - [x] Callback OAuth chặn chiếm tài khoản Google đã thuộc người dùng khác (`?auth_error=account_in_use`, menu avatar báo lỗi).
  - [x] Chặn gỡ tài khoản Google cuối cùng (409); gỡ tài khoản chính thì tự chuyển "Chính" sang tài khoản liên kết sớm nhất.
  - [x] Phiên có hạn 30 ngày (`exp`; token cũ tính từ `iat`), so chữ ký bằng `timingSafeEqual`, cookie `secure` ở production.
  - [x] Production từ chối chạy khi thiếu hoặc dùng giá trị mặc định công khai cho `SESSION_SECRET` / `CREDENTIAL_KEY` (`src/lib/auth/secrets.ts`).
  - [x] `CREDENTIAL_KEY` + định dạng `v2.` (`src/lib/auth/credential-crypto.ts`), vẫn đọc bản mã cũ; script `scripts/reencrypt-credentials.mjs` (`--dry-run`).
  - [ ] Gia hạn phiên tự động khi còn dưới 7 ngày: chuyển sang P2 (cần middleware).
- [x] **P1 myBK theo người dùng** (xong 28/11/2026, database đã reset):
  - [x] `MyBkAccount` thêm `userId` (duy nhất), `storePassword`, `authState`, `authFailCount`, `lastError`, `nextAttemptAt`; bảng `MyBkCache` theo MSSV thay cho 4 file `.mybk-*-cache.json` (đã xóa, thêm vào `.gitignore`).
  - [x] Mọi hàm đọc/đồng bộ (bảng điểm, TKB, lịch thi, CTĐT, ghi chú môn, ghi chú ôn thi, điểm thành phần) nhận `userId` và chỉ chạm dữ liệu của MSSV thuộc người đó; bỏ các `findFirst` toàn cục và MSSV mặc định gắn cứng.
  - [x] Nhận quyền MSSV: MSSV lấy từ phiên SSO / token (không tin MSSV client gửi); MSSV thuộc người khác → 409 `STUDENT_OWNED`. Ngắt kết nối chỉ gỡ tài khoản của chính mình (trước đây xóa của mọi người).
  - [x] Một cửa lấy token myBK (`ensureValidMyBkJwt`, `withMyBkJwt` trong `src/lib/mybk.ts`): khóa đăng nhập SSO theo MSSV, khóa đồng bộ bảng điểm theo người dùng, sai mật khẩu 2 lần → `NEEDS_REAUTH`, lỗi SSO → chờ 5 phút; lỗi đồng bộ không còn bị nuốt mà trả về dải "dữ liệu đã lưu".
  - [x] Mặc định không lưu mật khẩu SSO; công tắc "Đồng bộ nền" tạm thêm vào modal kết nối hiện tại (thiết kế lại ở P5).
- [x] **P2 Trang đăng nhập** (xong 28/11/2026):
  - [x] Trang `/login` (`src/app/(auth)/login`, `src/components/auth/login-card.tsx`): "Tiếp tục với Google HCMUT" (`hd=hcmut.edu.vn`) và "Dùng Google cá nhân", thông báo lỗi theo mã, đã đăng nhập thì vào thẳng `next`.
  - [x] Route group: các trang workspace nằm trong `src/app/(app)` (layout có header, dock, Ctrl K), trang đăng nhập không có khung app. Layout `(app)` kiểm tra lại người dùng còn tồn tại trong DB.
  - [x] `src/middleware.ts` (edge): chưa có phiên → trang về `/login?next=…`, API trả 401 `UNAUTHENTICATED`; còn dưới 7 ngày thì tự gia hạn phiên 30 ngày. Phiên ký/xác minh bằng Web Crypto (`src/lib/auth/session-token.ts`).
  - [x] OAuth có nonce (`state`) lưu trong cookie ký `mt_oauth` 10 phút (`src/lib/auth/oauth-state.ts`); `next` chỉ nhận đường dẫn nội bộ. Tách rõ `mode=login` (vào đúng người dùng sở hữu tài khoản) và `mode=link` (liên kết thêm vào người đang đăng nhập); các nút trong app đều dùng `link` và quay lại trang cũ (`src/lib/auth/links.ts`).
  - [x] Chính sách đăng ký `AUTH_ALLOWED_EMAILS` / `AUTH_ALLOWED_DOMAINS`.
  - [x] `AuthWatcher`: mọi phản hồi 401 `UNAUTHENTICATED` từ API đưa về `/login?next=<trang hiện tại>` một lần duy nhất. Đăng xuất về `/login`, không gỡ kết nối.
  - Lưu ý: dùng cookie ký thay cho bảng `OAuthState` dự kiến ở mục 3 (không cần đổi schema).
- [x] **P3 Lõi + API kết nối** (xong 28/11/2026):
  - [x] `src/lib/connections/`: `types.ts` (`ConnectionView`, trạng thái, `worstState`), `registry.ts` (`listConnections` chỉ đọc DB; gỡ / đặt chính tài khoản Google), `mybk-connection.ts` (kết nối, ngắt, tắt đồng bộ nền), `errors.ts` (mã lỗi dùng chung).
  - [x] API: `GET /api/connections`, `DELETE /api/connections/google/[id]`, `POST /api/connections/google/primary`, `POST|PATCH|DELETE /api/connections/mybk`. Route cũ `/api/mybk/connect`, `DELETE /api/user/me` dùng chung logic.
  - [x] Mã `SSO_EXPIRED` (myBK, đồ án) đổi thành `NEEDS_REAUTH` dùng chung; giao diện vẫn nhận mã cũ.
  - Trạng thái suy ra: Google không có refresh token → `NEEDS_REAUTH`; myBK hết hạn token mà không bật đồng bộ nền → `NEEDS_REAUTH`; hệ thống đồ án `NOT_CONNECTED` khi chưa có Google HCMUT. (Chưa thêm cột `authState` cho `GoogleAccount`.)
- [x] **P4 Giao diện kết nối** (xong 28/11/2026):
  - [x] `ConnectionsProvider` + `useConnections` / `useConnection` trong layout `(app)`; làm mới khi có `mt-connections-changed` (và sự kiện cũ) hoặc quay lại tab.
  - [x] Trang `/settings/connections` (`connections-center.tsx`): tài khoản Google (chính, HCMUT/cá nhân, quyền Gmail/Lịch, đặt chính, gỡ hai lần bấm), myBK (logo HCMUT, MSSV, đồng bộ lúc, công tắc Đồng bộ nền, làm mới, ngắt), hệ thống đồ án (dòng phụ thuộc Google HCMUT), thông báo (sắp có), đăng xuất.
  - [x] Menu avatar mới: chấm trạng thái tổng hợp, danh sách kết nối, "Quản lý kết nối". Mục "Kết nối tài khoản" trong Ctrl K.
  - [x] `ConnectionPrompt` (`connection-gate.tsx`) thay khung kết nối myBK ở Tổng quan, TKB, Lịch thi, Kết quả học tập, tab CTĐT.
  - [ ] Còn lại: Hộp thư, widget Gmail, trang Đồ án vẫn dùng khung riêng (đã gọi đúng luồng liên kết); `useMybkResource` chưa bỏ qua gọi API khi provider chưa nối.
- [x] **P5 Nhận diện myBK** (xong 29/11/2026):
  - [x] Modal đăng nhập myBK chia hai nửa (logo HCMUT trái, form phải), bỏ cách nhập token trên giao diện, hiện/ẩn mật khẩu, lỗi hiện trong form, công tắc "Tự động đăng nhập lại khi hết phiên" (mặc định tắt). Quản lý (làm mới, ngắt) chuyển về trang Kết nối tài khoản.
  - [x] Logo trường dùng chung (`HcmutMark`, `CseMark` trong `connection-bits.tsx`): không khung, chế độ tối chuyển trắng. Logo CSE tạo bản PNG nền trong suốt `public/brand/hcmut-cse.png` từ `hcmut-cse.jpg`.
  - [x] `MyBkSource` (`src/components/mybk/mybk-source.tsx`): chân "Nguồn myBK · đồng bộ … · myBK cập nhật …" trong 4 modal chi tiết (môn học, môn CTĐT, ca thi, buổi học); định dạng thời điểm myBK thống nhất.
  - [x] Trạng thái "Cập nhật lúc … + làm mới" thống nhất cho TKB, Lịch thi, Kết quả học tập (`MyBkSyncControls`).
  - Bỏ so với dự kiến: token màu `--brand-hcmut` (dùng thẳng logo), thanh tiến trình 3 bước khi kết nối (máy chủ xử lý trong một yêu cầu nên chỉ hiện "Đang đăng nhập và đồng bộ…").
- [x] **P6 Quyền Google tăng dần** (xong 29/11/2026):
  - [x] Đăng nhập chỉ xin `openid email profile`, `prompt=select_account`, `include_granted_scopes=true` (`buildGoogleAuthUrl`, `src/lib/connections/scopes.ts`).
  - [x] Cấp thêm quyền: `/api/auth/google?mode=link&scopes=gmail|calendar&account=<id>` (gợi ý đúng email tài khoản; chỉ nhận tài khoản của chính người dùng). Callback kiểm tra quyền thực sự được cấp (`auth_error=scope_denied` / `auth_ok=scope_granted`).
  - [x] Không có refresh token (vd sau khi xóa dữ liệu): tự xin lại một lần với màn đồng ý.
  - [x] API Gmail chỉ dùng tài khoản đã cấp quyền Gmail (`missingScope`, `withoutGmail`); đọc / đánh dấu thư và xuất lịch trả 403 `MISSING_SCOPE` khi thiếu quyền.
  - [x] Giao diện: Hộp thư và widget Gmail có "Cấp quyền Gmail"; hai modal xuất lịch đánh dấu tài khoản "Chưa cấp quyền" và nút chính thành "Cấp quyền Lịch"; trang Kết nối có nút "Cấp quyền Gmail / Lịch" cho từng tài khoản. `/api/user/me` trả `capabilities`, không trả chuỗi scope thô.
- [x] **P7 Hoàn tất thiết lập** (xong 29/11/2026): thẻ trên Tổng quan (`src/components/dashboard/setup-checklist.tsx`) với 3 bước Đăng nhập Google ✓, Kết nối myBK (mở modal tại chỗ), Liên kết Google HCMUT; thanh tiến độ, bước kế tiếp được nhấn mạnh; tự ẩn khi đủ, đóng được (nhớ theo người dùng trên trình duyệt). Khi thẻ đang hiện thì ẩn thẻ "Kết nối myBK" gọn để không trùng.

Thứ tự bắt buộc: P0 → P1 → P2 (vá rò rỉ dữ liệu giữa người dùng trước khi mở đăng ký). P3–P7 làm tuần tự; muốn thấy kết quả sớm có thể làm P5 song song sau P1.

Tái sử dụng: `Modal`, `useRetained` (`src/components/ui/modal.tsx`), `Button`, `Badge`, `Card`, `state.tsx`, `inputCls`/`Field`/`ModalHeader` (`src/components/thesis/form-bits.tsx`, nên chuyển vào `src/components/ui/`), `getValidAccessToken` và `getNarrowGoogleToken` (`src/lib/thesis/cse-client.ts`) cho quyền hẹp, mẫu khóa + backoff của `src/lib/thesis/sync.ts`.

## 9. Kiểm tra

- Mỗi giai đoạn: `npx tsc --noEmit` sạch; `curl` route trả đúng mã; **không chạy `next build` khi dev server đang chạy**; `prisma db push` chỉ thêm cột/bảng, xem diff trước và hỏi người dùng trước khi chạy.
- **P0:** gọi `/api/mybk/transcript`, `/api/exams/*` không có phiên → 401 `UNAUTHENTICATED`; người dùng A liên kết tài khoản Google của B → bị từ chối, B vẫn đăng nhập được; gỡ tài khoản Google duy nhất → bị chặn; phiên quá 30 ngày → về `/login`.
- **P1:** hai tài khoản workspace khác nhau: A kết nối myBK, B chưa → B thấy `ConnectionGate`, không thấy dữ liệu của A; B dùng MSSV của A → bị từ chối; dòng myBK cũ được người kết nối đúng MSSV nhận lại cùng dữ liệu; gọi song song TKB + thi + CTĐT khi token hết hạn → chỉ 1 lần đăng nhập SSO; mật khẩu sai 2 lần → `NEEDS_REAUTH`, dừng thử.
- **P2:** mở `/exams` khi chưa đăng nhập → `/login?next=/exams` → đăng nhập → quay về `/exams`; `next=https://evil.com` hoặc `//evil.com` → bị bỏ qua; sửa `state` → callback từ chối; email ngoài chính sách → thông báo "chưa được cấp quyền".
- **P4:** gỡ myBK ở trung tâm → chấm avatar đổi và trang Lịch thi hiện `ConnectionGate` không cần tải lại; còn dữ liệu đã lưu khi hết phiên myBK → vẫn hiện dữ liệu + dải "Đăng nhập lại".
- **P5:** modal kết nối myBK hiện đúng 4 trạng thái ở cả sáng/tối; công tắc Đồng bộ nền tắt → `encryptedPassword` trống trong DB; 4 modal chi tiết có dải "Nguồn: myBK".
- **P6:** đăng nhập mới chỉ xin tên/email; mở Hộp thư → "Cấp quyền Gmail" → sau khi đồng ý quay lại Hộp thư và tải được thư.
- Đăng nhập, đăng xuất, liên kết thêm Google, kết nối myBK đều do người dùng tự thao tác trên trình duyệt; trợ lý không nhập thông tin đăng nhập.

## 10. Rủi ro và câu hỏi mở

- Thay đổi chạm nhiều nơi đang chạy (token Gmail, Calendar, myBK): làm theo từng giai đoạn, route cũ giữ làm lớp mỏng tới khi giao diện chuyển xong, không xóa bảng/cột cũ cho tới khi người dùng xác nhận.
- Quyền tăng dần khiến người dùng phải đồng ý thêm một lần khi mở Gmail/Lịch lần đầu; giao diện phải giải thích rõ.
- Không lưu mật khẩu SSO thì không đồng bộ nền được khi JWT myBK hết hạn (thời hạn JWT myBK cần đo lại); giao diện ghi rõ đánh đổi này.
- SSO HCMUT có thể yêu cầu xác thực bổ sung (OTP, captcha): khi đó báo `NEEDS_REAUTH` với lời nhắn riêng, không thử lại.
- Chính sách đăng ký mở (để trống biến môi trường) chỉ dùng khi phát triển; triển khai thật phải đặt `AUTH_ALLOWED_DOMAINS` hoặc danh sách email.
- Cần chọn mã màu chính xác cho `--brand-hcmut` từ logo, kiểm tra độ tương phản ở chế độ tối.
