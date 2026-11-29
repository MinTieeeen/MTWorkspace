# Phân tích kết quả học tập: Thống kê và Mô phỏng điểm

> Trạng thái: **đã triển khai** (A1–A5). Phần Mô phỏng đã được làm lại thành **Mô phỏng v2** (mục 8), thay cho M1–M3 bên dưới.

## 1. Dữ liệu sẵn có và những gì đã kiểm chứng (đọc DB, 29/11/2026)

| Dữ liệu | Nguồn | Ghi chú |
|---|---|---|
| Điểm từng môn: `diemSo` (hệ 10), `diemChu`, `soTinChi`, `maHocKy` | `RawMyBkCourse` trong `src/lib/mybk.ts` (payload `/api/mybk/transcript`) | 55 bản ghi |
| Điểm thành phần: `key`, `label`, `weight` (%), `score` | `ComponentScoreItem` | Có cả môn đang học (vd PH1003: KTR 4.5, BTP 0, BTL 0, THI "VT") |
| GPA/CPA từng học kỳ: `diemTBTLHocKy`, `diemTBTLChung`, `diemTBTLChungHe10`, `soTCTLChung` | `RawMyBkSemester` | Số chính thức của trường |
| Khối kiến thức, tín chỉ yêu cầu/đạt, môn đang học, môn học lại | `/api/mybk/curriculum` (`blocks`, `inProgressCourseCodes`, `retakeCourseCodes`, `overview.sotctl` "116/128") | |

**Đã kiểm chứng:**
- **Điểm tổng kết môn = trung bình có trọng số của điểm thành phần, làm tròn 0.1**: khớp **41/41** môn đã có đủ điểm.
- **Ngưỡng điểm chữ** (khớp dữ liệu): A+ ≥ 9.5 · A 8.5–9.4 · B+ 8.0–8.4 · B 7.0–7.9 · C+ 6.5–6.9 · C 5.5–6.4 · D+ 5.0–5.4 · D 4.0–4.9 · F < 4.0. Hệ 4 dùng `letterToGpa4` có sẵn (`src/lib/grades.ts`).
- **Mã đặc biệt**: điểm môn 12 = MT (miễn), 21 = DT (đạt), 17 = RT (rút); điểm thành phần 13 = vắng thi. MT/DT tính tín chỉ tích lũy nhưng **không tính vào điểm trung bình**.
- **CPA không tái tạo chính xác từ danh sách môn**: tự tính ra 98 tín chỉ, CPA10 8.43, nhưng số chính thức là 116 tín chỉ, CPA10 8.38 (có môn miễn/đạt, môn ngoài danh sách, quy tắc học lại). ⇒ **Mô phỏng mục tiêu lấy số chính thức của học kỳ gần nhất làm gốc**, không tự tính lại CPA.

## 2. Bố cục tab "Phân tích"

- Thêm tab thứ 3 **"Phân tích"** vào `SegmentedTabs` ở `src/app/(app)/academic-results/page.tsx` (cạnh Bảng điểm, Tiến độ học tập). Ẩn như các tab khác khi chưa kết nối myBK.
- Bên trong có thanh chuyển nhỏ **Thống kê | Mô phỏng** để trang không quá dài. Nút chuyển hệ điểm **Hệ 4 / Hệ 10** dùng chung cho cả hai.
- Dùng lại dữ liệu đã tải: payload bảng điểm của trang và `useMybkResource("/api/mybk/curriculum")` (dùng chung cache với tab Tiến độ). **Không thêm API mới.**

## 3. Thống kê (đề xuất các phần)

| # | Phần | Nội dung | Dữ liệu |
|---|---|---|---|
| S1 | **Chỉ số chính** | CPA hệ 4 / hệ 10, tín chỉ tích lũy / tổng CTĐT, xếp loại hiện tại và **khoảng cách tới bậc trên** (vd "còn 0.10 để lên Xuất sắc"), số môn đã đạt / học lại | học kỳ gần nhất, CTĐT |
| S2 | **Xu hướng theo học kỳ** | Cột GPA học kỳ + đường CPA tích lũy; bấm cột xem môn của học kỳ đó; đánh dấu học kỳ cao nhất / thấp nhất | `semesters` |
| S3 | **Phân bố điểm chữ** | Cột theo A+…F, chuyển "theo số môn / theo tín chỉ"; tỉ lệ môn đạt A trở lên | `courses` |
| S4 | **Theo khối kiến thức** | Điểm TB và tín chỉ đạt/yêu cầu của từng khối (đại cương, cơ sở ngành, chuyên ngành…), chỉ ra khối mạnh/yếu | `blocks` |
| S5 | **Điểm thành phần** | TB theo loại (kiểm tra, bài tập, bài tập lớn, thí nghiệm, thi) và chênh lệch **điểm thi so với điểm quá trình** | `componentScores` |
| S6 | **Môn nổi bật** | 5 môn cao nhất / thấp nhất; **môn kéo CPA nhiều nhất** (tín chỉ × (điểm − CPA)); lịch sử học lại và mức cải thiện | `courses`, `retakeCourseCodes` |
| S7 | **Tiến độ tốt nghiệp** | Tín chỉ theo học kỳ, tín chỉ còn lại, tốc độ TB ⇒ số học kỳ dự kiến còn lại | `semesters`, CTĐT |

Biểu đồ vẽ bằng **SVG tự viết** (cột, đường, thanh ngang) theo token màu sẵn có, **không thêm thư viện**; tuân theo hướng dẫn skill `dataviz` khi làm (màu, nhãn, sáng/tối, có số liệu dạng chữ cho trình đọc màn hình).

## 4. Mô phỏng điểm

### M1. Môn đang học: điểm thành phần → điểm tổng kết
- Liệt kê các môn học kỳ hiện tại (môn chưa có điểm chữ / trong `inProgressCourseCodes`), mỗi môn một thẻ.
- Mỗi thành phần hiện **trọng số** và điểm: đã có từ myBK thì điền sẵn (vẫn sửa được để thử), chưa có thì để trống, nhập bằng ô số + thanh trượt 0–10 bước 0.1. "Vắng thi" (13) tính là 0, kèm cảnh báo.
- Kết quả cập nhật ngay: **điểm tổng kết (làm tròn 0.1), điểm chữ, hệ 4**, thanh màu theo ngưỡng.
- **"Cần bao nhiêu?"**: chọn điểm chữ mục tiêu ⇒ tính điểm tối thiểu cho các thành phần còn trống (mặc định chia đều; hoặc chọn một thành phần, vd chỉ còn điểm thi). Trả lời rõ "không thể đạt (cần > 10)" hoặc "đã chắc chắn đạt".
- Môn không có điểm thành phần trên myBK: cho nhập nhanh điểm tổng dự kiến.

### M2. Mục tiêu CPA với tín chỉ còn lại
- Gốc chính thức: CPA hiện tại (`diemTBTLChung` hoặc `diemTBTLChungHe10`) và **N = tín chỉ đã tính điểm** (ước tính = `soTCTLChung` − tín chỉ MT/DT; cho phép sửa tay, ghi rõ "ước tính").
- Đầu vào: CPA mục tiêu (hoặc chọn nhanh mức Xuất sắc / Giỏi / Khá), **tín chỉ còn lại R** (mặc định = tổng CTĐT − tích lũy, cộng tín chỉ đang học; sửa được).
- Kết quả: **điểm TB cần đạt trên R tín chỉ** = (mục tiêu × (N + R) − CPA × N) / R, kèm trạng thái khả thi, và **gợi ý tổ hợp điểm chữ** (vd "TB 3.7 ≈ 2/3 số tín chỉ đạt A, 1/3 đạt B+").
- Tùy chọn nâng cao: tính thêm hiệu ứng **học cải thiện** một môn đã học (chọn môn + điểm mới). Đánh dấu là ước tính vì quy tắc học lại của trường chưa kiểm chứng.

### M3. Dự báo học kỳ này
- Lấy kết quả M1 (điểm chữ dự kiến của các môn đang học) ⇒ **GPA học kỳ dự kiến, CPA dự kiến sau học kỳ, xếp loại dự kiến**, so với hiện tại (mũi tên tăng/giảm).

**Xếp loại tốt nghiệp (hệ 4)**: Xuất sắc ≥ 3.6 · Giỏi ≥ 3.2 · Khá ≥ 2.5 · Trung bình ≥ 2.0. Đặt trong một hằng số, ghi chú "theo quy chế đào tạo, cần đối chiếu"; chưa xử lý điều kiện hạ bậc (tỉ lệ tín chỉ học lại).

### Lưu kịch bản
`localStorage` khóa `mt-sim:<MSSV>`: điểm giả định từng thành phần, mục tiêu CPA, R/N đã sửa. Bọc try/catch; có nút **"Đặt lại"** cho từng môn và toàn bộ. Khi myBK cập nhật điểm thật cho một thành phần, giá trị thật thay giá trị giả định (đánh dấu "đã có điểm thật").

## 5. Cấu trúc code

| File | Nội dung |
|---|---|
| `src/lib/grade-scale.ts` (mới, thuần) | `scoreToLetter`, `letterToGpa4Num`, `roundScore` (làm tròn 0.1 an toàn số thực), `CLASSIFICATION` (mức xếp loại), mã đặc biệt; tái dùng/bổ sung `src/lib/grades.ts` |
| `src/lib/analytics/stats.ts` (mới, thuần) | Hàm tính S1–S7 từ payload bảng điểm + CTĐT |
| `src/lib/analytics/simulate.ts` (mới, thuần) | `computeCourseScore`, `requiredForTarget` (cho M1), `cpaTargetPlan`, `letterMixFor` (M2), `projectSemester` (M3) |
| `src/components/analytics/analytics-tab.tsx` | Khung tab, thanh Thống kê / Mô phỏng, nút Hệ 4 / Hệ 10 |
| `src/components/analytics/stats/*.tsx` | Các thẻ S1–S7 và biểu đồ SVG nhỏ (`bar-chart.tsx`, `line-chart.tsx`) |
| `src/components/analytics/simulate/*.tsx` | `course-simulator.tsx` (M1), `cpa-goal.tsx` (M2), `semester-forecast.tsx` (M3), `use-sim-storage.ts` |
| `src/app/(app)/academic-results/page.tsx` | Thêm tab "Phân tích" |

Tái dùng: `Card`, `CardHeader`, `Badge`, `SegmentedTabs`, `Button`, `EmptyState`, `Skeleton` (`src/components/ui/*`), `gradeTone`, `letterToGpa4`, `formatScore10`, `formatComponentScore` (`src/lib/grades.ts`), `useMybkResource`.

## 6. Lộ trình

- [x] **A1 Lõi tính toán** (xong 29/11/2026): `src/lib/grade-scale.ts`, `src/lib/analytics/simulate.ts`, `src/lib/analytics/stats.ts`.
  - Kiểm chứng dữ liệu thật: `computeCourseScore` khớp 41/41 môn, `scoreToLetter` khớp 38/38; "cần bao nhiêu điểm" đúng biên (thiếu 0.1 là tụt bậc); số chính thức CPA 3.5 · 116 TC · Giỏi (còn 0.1 lên Xuất sắc).
  - Điều chỉnh so với kế hoạch: tín chỉ còn lại mặc định = **max(tín chỉ còn thiếu để tốt nghiệp, tín chỉ đang học)** (`defaultRemainingCredits`), vì học kỳ có thể học nhiều hơn phần còn thiếu (học lại / học thêm).
  - Ghi chú dữ liệu: môn đang học có thể có điểm thành phần 0 do myBK chưa nhập (vd PH1003 BTP/BTL = 0); giao diện M1 cần cho sửa các giá trị này.
- [x] **A2 Thống kê** (xong 29/11/2026): tab "Phân tích" (`src/components/analytics/analytics-tab.tsx`) với thanh Thống kê / Mô phỏng và nút Hệ 4 / Hệ 10 (nhớ theo trình duyệt); S1 thẻ chỉ số, S2 xu hướng (cột GPA học kỳ + đường CPA, cùng một trục), S3 phân bố điểm chữ (theo số môn / tín chỉ), S4 khối kiến thức. Biểu đồ SVG tự viết (`chart-kit.tsx`), có tooltip khi rê chuột / focus bàn phím và "Xem dạng bảng".
  - Màu biểu đồ `--viz-1` / `--viz-2` (globals.css) đã chạy validator: đạt CVD và độ tương phản ở cả sáng/tối; màu chủ đạo bản tối của app không đủ độ bão hòa nên biểu đồ dùng bước xanh sáng hơn; cam ở chế độ sáng dưới 3:1 ⇒ luôn có chú thích + bảng số liệu.
  - Đã dựng biểu đồ với dữ liệu thật ra ảnh để kiểm tra bố cục (sửa nhãn CPA cuối bị đè lên cột).
- [x] **A3 Mô phỏng môn đang học (M1)** + lưu kịch bản: `simulate/course-simulator.tsx`, `sim-model.ts`, `use-sim-storage.ts` (khóa `mt-sim:<MSSV>`).
- [x] **A4 Mục tiêu CPA (M2) + Dự báo học kỳ (M3)**: `simulate/cpa-goal.tsx`, `semester-forecast.tsx`; môn học lại được tính là thay điểm lần học cũ (ước tính), cả ở M2 và M3.
- [x] **A5 Bổ sung**: S5 `stats/component-bars.tsx`, S6 `stats/course-highlights.tsx` (môn kéo CPA lên/xuống, lịch sử học lại), S7 `stats/graduation-card.tsx`; học cải thiện trong M2 (`improvementCandidates`, lưu ở `cpa.improve`); sửa tràn ngang trên điện thoại.

## 7. Kiểm tra

- **Công thức (A1)**: script đọc DB (chỉ đọc, chạy từ scratchpad bằng `npx tsx`, không thêm phụ thuộc vào dự án) gọi `computeCourseScore` trên 41 môn đã đủ điểm ⇒ phải khớp `diemSo` 41/41; `scoreToLetter(diemSo)` khớp `diemChu` mọi môn có điểm chữ thang 4.
- **M1**: PH1003 nhập KTR 4.5, BTP/BTL/THI giả định ⇒ điểm tổng đúng bằng tay; "cần bao nhiêu điểm thi để đạt B" trả giá trị đúng biên (ví dụ thử thêm 0.1 thì đổi bậc).
- **M2**: với gốc 116 TC / CPA 3.5, R = 12, mục tiêu 3.6 ⇒ đúng công thức; mục tiêu không khả thi báo rõ.
- **Thống kê**: tổng số môn/tín chỉ trong phân bố khớp bảng điểm; điểm xu hướng khớp từng học kỳ.
- `npx tsc --noEmit` sạch; kiểm tra trên dev server đang chạy của người dùng (không bật server thứ hai); xem cả sáng/tối và màn hình hẹp.
- Rủi ro đã nêu: quy tắc học lại, điều kiện hạ bậc xếp loại, điểm liệt môn thi (nếu có) chưa kiểm chứng ⇒ hiển thị nhãn "ước tính" ở các con số phụ thuộc.

## 8. Mô phỏng v2: đợt mô phỏng lưu DB (thay M1–M3)

> Trạng thái: **đã triển khai** (29/11/2026).

- **Đợt mô phỏng** (bảng `GradeSimulation`, `prisma db push`, chỉ thêm bảng): mỗi đợt có tên, mục đích (Dự báo học kỳ · Mục tiêu CPA · Học cải thiện · Tự do), ghi chú, học kỳ, danh sách môn (`coursesJson`) và cài đặt (`settingsJson`: CPA mục tiêu, hệ điểm, TC tính CPA, TC còn lại). Không còn `localStorage` `mt-sim:<MSSV>`.
- **Chỉ lưu phần người dùng nhập**: điểm thật luôn đọc lại từ myBK lúc hiển thị. Ô có điểm thật bị khóa, có nút sửa (lưu `base` = điểm thật lúc sửa) và nút trả về điểm thật; khi myBK đổi điểm thì dùng điểm mới (trạng thái `stale`).
- **Môn**: tự lấy toàn bộ môn TKB học kỳ hiện tại, kể cả môn đã có điểm tổng kết (dùng `diemSo` chính thức khi không có ô nào bị sửa). Thêm được môn CTĐT chưa học hoặc môn học cải thiện (thay lần học cũ). Môn không có thành phần trên myBK dùng thành phần tự khai báo (mặc định 20/30/50). **Bỏ chế độ nhập điểm tổng kết.**
- **Kết quả**: GPA học kỳ, CPA sau kỳ (hệ 4/10), xếp loại trước → sau, khoảng có thể đạt (ô trống = 0 / = 10), số môn đủ điểm.
- **Mục tiêu**: TB cần đạt trên các môn chưa đủ điểm; phần thiếu được chia theo trần từng môn (môn bị chặn trần phải đạt tối đa, phần còn lại chia đều), ra điểm chữ / điểm số tối thiểu mỗi môn; "Áp dụng" gán mục tiêu cho từng môn để thẻ môn hiện điểm cần cho từng ô trống. Thêm TB cần đạt đến tốt nghiệp kèm gợi ý tổ hợp điểm chữ.
- **Nhập liệu**: chỉ ô nhập (không thanh kéo), nhận "," và "."; "v"/"vt" = vắng thi; Enter nhảy tới ô trống kế tiếp trên toàn bảng, Shift+Enter đi lùi, Esc hủy. Công cụ nhanh mỗi môn: mục tiêu điểm chữ, "Điền ô trống", "Điền theo mục tiêu", đặt lại, ẩn/xóa. Tự lưu sau ~0.8s, đẩy lưu khi rời trang.

| File | Nội dung |
|---|---|
| `prisma/schema.prisma` | model `GradeSimulation` |
| `src/lib/analytics/sim-doc.ts` | Kiểu dữ liệu, kiểm tra đầu vào (`parseCreate`, `parsePatch`) |
| `src/lib/analytics/sim-repo.ts` | Truy cập DB theo `userId` |
| `src/lib/analytics/sim-route.ts`, `src/app/api/analytics/simulations/**` | API `GET/POST` danh sách, `GET/PATCH/DELETE` một đợt, nhân bản bằng `{copyFrom}` |
| `src/lib/analytics/sim-engine.ts` | `buildSimContext`, `resolveCourse`, `evaluateSim`, `goalPlan` |
| `src/lib/analytics/simulate.ts` | Thêm `requiredForScore` (mục tiêu theo điểm hệ 10) |
| `src/components/analytics/simulate/*` | `sim-workspace`, `course-card`, `score-input`, `sim-result`, `sim-dialogs`, `sim-model`, `use-simulations` |

**Đã kiểm chứng** (script đọc DB, chỉ đọc): 38/38 môn đã có điểm cho đúng điểm chính thức; sửa một ô thì tính lại đúng từ thành phần; mục tiêu 3.45 với PH1003 (vắng thi, bị chặn ở C) cho kết quả sau khi áp dụng là CPA 3.4505; API từ chối khi chưa đăng nhập (401); user khác không đọc/sửa/xóa được đợt (dữ liệu thử đã xóa). **Chưa kiểm tra giao diện trên trình duyệt.**

### 8.1 Cập nhật: nhiều học kỳ, popup nhập điểm, CTĐT (29/11/2026)

- **Nhiều học kỳ trong một đợt**: `coursesJson` lưu `SimSemesterDoc[]` (`{code, courses}`); dữ liệu dạng cũ (mảng môn) vẫn đọc được. Thêm học kỳ kế tiếp (1 → 2 → Hè → 1 năm sau, tối đa 8). Mỗi môn chỉ ở một học kỳ trong đợt. CPA tính nối tiếp: CPA sau kỳ trước là gốc của kỳ sau (`evaluateChain`); mục tiêu tính trên toàn bộ môn của đợt.
- **Bỏ thành phần mặc định 20/30/50**: môn chưa có thành phần trên myBK bắt đầu trống, người dùng tự thêm thành phần và trọng số.
- **Nhập điểm trong popup của từng học kỳ**; màn chính là bảng tóm tắt đầy đủ:
  - chỉ số GPA kỳ và CPA sau kỳ, mỗi chỉ số có cả hệ 4 và hệ 10;
  - xếp loại trước và sau kỳ;
  - CPA thấp nhất và cao nhất có thể đạt;
  - từng môn: hệ 10, điểm chữ, hệ 4, kèm bảng thành phần (trọng số, điểm, nguồn, điểm cần đạt).
- **Thêm môn**:
  - mọi môn trong CTĐT, nhóm theo khối; chọn môn đã đạt thì tính là học lại (`IMPROVE`);
  - tab "Tự chọn tự do" để tự nhập tên môn, mã (không bắt buộc, mặc định `TCTD<n>`) và số tín chỉ (`FREE`).
  - Bỏ tab "Cải thiện".
- **CTĐT** (`src/lib/analytics/sim-ctdt.ts`, thẻ `ctdt-card.tsx`):
  - Mỗi khối có các số: yêu cầu, đã đạt, thêm từ đợt (môn chưa đủ điểm coi như dự kiến đạt, môn F không tính), chuyển, tính, dư.
  - Môn học lại không cộng tín chỉ. Môn ngoài CTĐT và môn tự nhập tính vào Tự chọn tự do.
  - Tín chỉ dư của khối tự chọn (vd tự chọn chuyên ngành) được chuyển sang Tự chọn tự do đến khi đầy. Bật/tắt bằng `settings.transferOverflow`, mặc định bật. Phần còn dư thì không được tính tốt nghiệp.
  - Kiểm chứng với CTĐT thật: thêm 6 TC tự chọn chuyên ngành (khối đã đủ 15/15) và 3 TC tự chọn tự do thì chuyển 3 TC, còn dư 3 TC; tổng tính tốt nghiệp từ 116 lên 122/128.

### 8.2 Cập nhật: 2 loại mô phỏng, tùy chọn tính môn học kỳ hiện tại (29/11/2026)

- Chỉ còn 2 mục đích: **Dự báo học kỳ** và **Mục tiêu CPA**. Đợt cũ mang mục đích "Học cải thiện" hoặc "Tự do" được đọc thành "Dự báo học kỳ". Học lại vẫn làm được bằng cách thêm môn đã đạt từ CTĐT.
- Hộp thoại tạo đợt không còn danh sách tích chọn từng môn TKB:
  - **Dự báo học kỳ** luôn lấy các môn học kỳ hiện tại.
  - **Mục tiêu CPA** có ô "Tính cả các môn học kỳ hiện tại" (mặc định bật). Tắt thì đợt bắt đầu từ học kỳ kế tiếp, không có môn đang học, và mục tiêu tính từ CPA chính thức hiện tại.

### 8.3 Cập nhật: thuật ngữ và form (29/11/2026)

- Toàn bộ chữ hiển thị trong nền tảng: "CPA" được đổi thành **"Điểm TBTL"** và "TC" thành **"Tín chỉ"**. Định danh trong code (`cpa4`, `CPA_TARGET`…) giữ nguyên.
- Form không còn giá trị điền sẵn, thay bằng placeholder "Ví dụ: …". Trường bắt buộc có dấu `*`. Áp dụng cho:
  - tạo đợt mô phỏng;
  - mục tiêu và cài đặt gốc (giá trị mặc định hiện ở placeholder);
  - thành phần tự khai báo;
  - môn tự chọn tự do;
  - cuộc họp, ghi chú (mẫu nhật ký tuần chỉ hiện ở placeholder), công việc, đồ án nhập tay;
  - đăng nhập myBK.
- Hộp thoại tạo đợt chỉ còn mục đích, tên đợt và (với mục tiêu điểm TBTL) điểm mục tiêu. Đợt luôn lấy học kỳ hiện tại; ghi chú sửa ở đầu đợt sau khi tạo.

### 8.4 Cập nhật: tách giao diện 2 loại đợt, popup nhập điểm hai cột (29/11/2026)

- **Dự báo học kỳ**: chỉ có học kỳ hiện tại (`semester-panel.tsx`) và thẻ kết quả. Không có mục tiêu, không có CTĐT, không thêm được học kỳ.
- **Mục tiêu điểm TBTL**: gồm nhiều học kỳ, nút thêm học kỳ, và ba thẻ kết quả, mục tiêu, CTĐT.
- Sau khi tạo đợt, mục đích chỉ hiển thị (badge), không đổi được.
- Bảng học kỳ gọn hơn:
  - một ô chỉ số GPA học kỳ và một ô điểm TBTL sau kỳ, mỗi ô có hệ 4 và hệ 10;
  - bảng môn: thành phần hiện thành chip nhỏ dưới tên môn;
  - trạng thái môn bằng icon: điểm chính thức, đủ điểm, thiếu điểm, chưa có thành phần.
- **Popup nhập điểm** (`semester-editor.tsx`) chia hai cột:
  - bên trái là danh sách môn kèm icon trạng thái và điểm;
  - bên phải là các cột điểm của môn đang chọn (thành phần · trọng số · điểm);
  - ở môn tự khai báo thành phần, **Tab tại ô điểm cuối** ghi điểm rồi tạo cột điểm mới và đưa con trỏ vào ô tên.
- Bỏ mục tiêu từng môn (chọn điểm chữ mục tiêu, "Điền theo mục tiêu", cột "Cần đạt", nút "Áp dụng cho các môn"). Thẻ Mục tiêu vẫn liệt kê điểm tối thiểu từng môn cần đạt.
- Xóa `course-card.tsx` và `semester-summary.tsx`.

### 8.5 Cập nhật: LOV cột điểm, nhãn Cải thiện, thẻ CTĐT gọn (29/11/2026)

- **Danh mục loại cột điểm** (bảng `GradeComponentType`: `label`, `sortOrder`, `active`):
  - API `GET /api/analytics/component-types`; nếu bảng trống thì tự tạo 7 giá trị mặc định: Kiểm tra giữa kỳ, Thi, Bài tập, Bài tập lớn, Thí nghiệm/Thực tập xưởng, Đồ án, Đồ án TN/Luận văn TN/Luận án TN.
  - Thành phần tự khai báo chọn tên từ danh sách này; tên cũ không có trong danh mục vẫn được giữ.
- Môn học lại / cải thiện chỉ ghi **"Cải thiện"** (không ghi điểm cũ).
- Ô chỉ số (GPA học kỳ, Điểm TBTL):
  - tên chỉ số ở trên, xếp loại là nhãn riêng;
  - hai cột Hệ 4 / Hệ 10 cùng cỡ chữ;
  - mức thay đổi ghi kèm "từ <giá trị trước>".
- Thẻ CTĐT:
  - chỉ hiện tóm tắt (tín chỉ tính tốt nghiệp, còn thiếu, dư) và ô chuyển dư sang Tự chọn tự do;
  - có danh sách ngắn các khối bị thay đổi;
  - bảng đầy đủ từng khối nằm trong popup "Xem chi tiết từng khối".

### 8.6 Cập nhật: điểm TBTL chính xác, nhập thẳng điểm tổng kết (29/11/2026)

- **Điểm TBTL gốc của mô phỏng được tính lại đủ chữ số thập phân** (`preciseCumulative` trong `sim-ctdt.ts`):
  - Lý do: API trường trả hệ 4 một chữ số thập phân (3.5) và hệ 10 hai chữ số (8.38).
  - Cách tính: các môn đã đạt trong CTĐT, mỗi môn một lần, có điểm chữ thang 4; bỏ MT/DT.
  - Chỉ dùng khi làm tròn khớp số chính thức, ngược lại quay về số chính thức.
  - Kiểm chứng với tài khoản hiện tại: 110 tín chỉ, hệ 4 = 3.5227, hệ 10 = 8.3764, làm tròn khớp 3.5 / 8.38.
  - Tín chỉ tính điểm TBTL mặc định giờ là 110. Trước đây ước tính 108 vì bảng điểm thiếu điểm chữ của SP1033, CO2013, CO2017, CO2039.
- Dữ liệu DB có hai mã sinh viên; các phép kiểm chứng đều lọc theo từng sinh viên.
- **Nhập thẳng điểm tổng kết**:
  - Cột phải của popup nhập điểm có 2 tab: "Điểm thành phần" | "Điểm tổng kết". Tab đang chọn chính là cách đang dùng để tính (`doc.mode`, `doc.total`).
  - Điểm tổng kết nhập vào thay cho điểm chính thức hoặc điểm tính từ thành phần. Để trống thì môn chưa đủ điểm (môn đã có điểm chính thức thì vẫn dùng điểm chính thức).
  - Khoảng thấp nhất / cao nhất lấy 0 và 10 cho môn còn trống.

### 8.7 Cập nhật: chọn môn tính vào khối tự chọn (29/11/2026)

- **Ứng viên** của mỗi khối tự chọn (không phải TCTD): các môn đã đạt chính thức trong khối và các môn mô phỏng của đợt thuộc khối đó.
- **Chọn môn** (`settings.electiveSelections[blockId]`):
  - Mặc định tự động lấy điểm cao nhất (hệ 4 → hệ 10 → môn chính thức trước) cho đến khi đủ tín chỉ yêu cầu.
  - Người dùng có thể tự tích chọn trong popup "Chọn môn" (`elective-select-dialog.tsx`), hoặc bấm "Tự động theo điểm" để quay lại mặc định.
- **Môn không được chọn:**
  - chuyển sang Tự chọn tự do nếu bật tùy chọn và còn chỗ (điểm cao trước, cả môn phải vừa chỗ trống);
  - còn lại là **dư**: không tính tốt nghiệp, **bỏ khỏi điểm TBTL**. Môn chính thức bị dư thì bị trừ khỏi gốc (`excludeFromBase`); môn mô phỏng bị dư thì không tính vào kỳ (`ResolvedCourse.excluded`).
- Chỉ áp dụng cho đợt "Mục tiêu điểm TBTL". Thẻ CTĐT liệt kê các khối tự chọn có thể chọn môn (nhiều môn hơn yêu cầu, có môn mô phỏng, hoặc đã tự chọn). Bảng chi tiết từng khối cũng có nút chọn môn. Bảng học kỳ ghi "Dư, không tính điểm TBTL" ở môn dư.
- Giả định cần đối chiếu quy chế: điểm TBTL chỉ tính các môn được CTĐT công nhận (môn dư không tính). Giả định này khớp với cách tính lại 110 tín chỉ ở mục 8.6.
- Kiểm chứng: xem phần kết quả thêm 2 môn CO3013 (9.8) và CO3015 (5.8) vào khối Tự chọn chuyên ngành ở trên.
- Popup chọn môn cập nhật ngay: tích hoặc bỏ tích là lưu luôn, phần phân bổ được tính lại. Cột "Trạng thái" và dòng tổng (tính vào khối / chuyển Tự chọn tự do / dư) luôn theo kết quả mới nhất. Một môn bị đẩy ra khỏi khối sẽ tự chuyển sang Tự chọn tự do hoặc dư tùy chỗ trống và tùy chọn chuyển. Không còn nút Lưu/Hủy, chỉ có "Tự động theo điểm" và "Xong".
- **Popup xếp môn dạng kéo thả** (thay danh sách tích chọn), gồm 3 ô: khối tự chọn (vd Tự chọn chuyên ngành) · Tự chọn tự do · Dư, không tính.
  - Kéo một hàng vào ô để xếp môn; mỗi hàng cũng có ô chọn "chuyển tới" để dùng bàn phím hoặc điện thoại.
  - Mỗi lần xếp được lưu và tính lại ngay. Môn hiển thị ở ô theo **kết quả tính thật**.
  - Xếp vào "Dư" lưu ở `settings.electiveExcess`; môn đó không được chuyển sang Tự chọn tự do (`projectCurriculum(..., forcedExcess)`).
  - Ô Tự chọn tự do hiện số tín chỉ đã tính trên yêu cầu, kèm số tín chỉ đến từ môn khác.
- **Cảnh báo khi đóng** (nút Xong, nút đóng, Esc, bấm ra ngoài): nếu khối chưa đủ tín chỉ, môn xếp vào khối nhưng khối đã đủ, hoặc môn xếp vào Tự chọn tự do nhưng hết chỗ / đang tắt chuyển, thì hiện khung cảnh báo liệt kê vấn đề, có hai nút "Quay lại sửa" / "Vẫn đóng".
- Trang Kết quả học tập có 4 tab ngang hàng: Bảng điểm · Tiến độ học tập · **Thống kê** · **Mô phỏng**. Bỏ thanh chuyển Thống kê / Mô phỏng bên trong tab Phân tích cũ (`AnalyticsTab` nhận prop `view`).
- Thẻ CTĐT gọn lại:
  - một dải 3 số (tính tốt nghiệp / còn thiếu / dư);
  - một ô tích "Chuyển tín chỉ dư sang Tự chọn tự do";
  - một danh sách khối (khối thay đổi và khối tự chọn), nút "Xếp môn" nằm ngay trên dòng khối;
  - liên kết "Xem chi tiết từng khối".
- Cảnh báo khi đóng popup xếp môn chỉ hiện nếu có xếp lại môn trong lần mở đó. Mở rồi đóng mà không đổi gì thì không báo lại.
