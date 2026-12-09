# test-analysis-report.md — Bước 3: Test Analysis

> Đầu vào: `test-execution-report.md`, Business Context (`doc/waitlist-api.md`, AC-01.x, US-02), `development-handoff.md`, source code liên quan.
> Bước này **chưa kết luận Release Readiness**.

## 1. Test Execution Summary

- 129 test được chạy: 124 pass, 5 fail. Cả 5 fail đều thuộc API Testing (validation số nguyên).
- Integration (12/12) và regression (101/101) đều pass. Các rủi ro chính trong `qa-context.md` gồm R1 (đồng thời), R3 (phân quyền), R4 (luồng cũ) và R5 (cờ tính năng/migration chạy lại) không lộ ra defect.
- Ngoài bộ test, QA phát hiện thêm một defect về môi trường/triển khai (DEF-04) khi chạy trên DB dùng chung.

## 2. Defects Identified

### DEF-01 — Số nguyên được parse "dễ dãi" (Medium)

- **Tái hiện:** `POST /api/waitlist` với `doctorId: "1abc"` hoặc `1.5` → **201**, mục chờ lưu với `doctorId = 1`.
- **Expected:** 400 `doctorId không hợp lệ` (spec: "Không phải số nguyên dương").
- **Phạm vi:** Cùng nguyên nhân khiến `/api/waitlist/1abc/cancel` được hiểu thành id 1 và `X-Demo-User-Id: 1abc` đăng nhập được như user 1 (đã kiểm bằng curl trên môi trường Docker).
- **AC/BR bị ảnh hưởng:** AC-01.4, hợp đồng API.

### DEF-02 — Id vượt int32 gây 500 (Medium)

- **Tái hiện:** `doctorId: 3000000000`, `currentAppointmentId: 99999999999` hoặc `POST /api/waitlist/99999999999/cancel` → **500**.
- **Expected:** 404 (không tìm thấy) hoặc 400 (không hợp lệ).
- **AC/BR bị ảnh hưởng:** AC-01.2, AC-01.4, US-02. Các lỗi 500 này còn làm nhiễu log và giám sát lỗi.

### DEF-03 — Lỗi 500 lộ thông điệp nội bộ của PostgreSQL (Medium, bảo mật)

- **Tái hiện:** như DEF-02. Body trả về là `{"error":"value \"3000000000\" is out of range for type integer"}`.
- **Expected:** thông điệp chung, ví dụ `Lỗi máy chủ`. Chi tiết chỉ ghi vào log.
- **Ảnh hưởng:** Lộ thông tin kiểu dữ liệu và cấu trúc DB (CWE-209). Lỗi nằm ở error handler chung trong `server.js`, nên mọi API, cả cũ lẫn mới, đều bị.

### DEF-04 — Migration không đồng bộ schema đã tồn tại (Medium, triển khai)

- **Tái hiện:** Một DB đã có bảng `waitlist_entries` từ phiên bản trước, với `type NOT NULL`. Chạy migrate xong, `POST` không có `type` → **500** (`23502`). Thực tế lỗi này làm 22/101 test fail khi chạy trên DB `:55432` dùng chung với project khác.
- **Expected:** Migration đưa schema về đúng phiên bản hiện tại, hoặc phát hiện schema lệch và dừng khởi động với thông báo rõ ràng.
- **Ảnh hưởng:** Rủi ro khi triển khai lên môi trường đã từng chạy bản waitlist thử nghiệm; kế hoạch rollback/roll-forward bằng cờ tính năng không che được lỗi này.

## 3. Impact Assessment

| Defect | Mức | BR/AC | Có chặn luồng chính? | Ai bị ảnh hưởng |
| --- | --- | --- | --- | --- |
| DEF-01 | Medium | AC-01.4 | Không. Chỉ xảy ra với client gửi dữ liệu sai; UI tương lai gửi số chuẩn | Toàn vẹn dữ liệu; API cũ cũng bị |
| DEF-02 | Medium | AC-01.2, AC-01.4, US-02 | Không | Vận hành (500 giả), giám sát |
| DEF-03 | Medium | NFR bảo mật | Không | Bảo mật thông tin, áp dụng toàn hệ thống |
| DEF-04 | Medium | T01 | Có, nếu môi trường đích có schema cũ | Triển khai, vận hành |

Không có defect Critical/High. Không có defect nào vi phạm A1, A2, A4, A5 hay phân quyền.

## 4. Possible Root Causes

| Defect | Nguyên nhân có thể | Vị trí |
| --- | --- | --- |
| DEF-01 | `toInt` dùng `Number.parseInt`, nên cắt phần đuôi (`"1abc"` → 1, `1.5` → 1). Code dùng chung từ bản base | `src/utils/validate.js` (`toInt`); được gọi ở `waitlistService`, `authService`, `appointmentService`, `slotService`, `doctors.routes` |
| DEF-02 | Không kiểm tra cận trên trước khi đưa vào cột `integer`, nên PostgreSQL ném `22003` và lỗi rơi xuống nhánh 500 | `waitlistService.parseRegistrationInput`, `cancelWaitlistEntry`; error handler `server.js` |
| DEF-03 | Error handler trả `error.message` cho mọi status, kể cả ≥ 500 | `server.js` (middleware lỗi cuối) |
| DEF-04 | `CREATE TABLE IF NOT EXISTS` không có bước kiểm tra phiên bản; ADR-005 chọn migration đơn giản không đánh version | `src/db/migrate.js`, ADR-005 |

## 5. Regression Testing Recommendations

| Sau khi sửa | Regression cần chạy |
| --- | --- |
| DEF-01: dùng parse số nguyên chặt (`/^[1-9]\d*$/`) cho waitlist | Chạy lại API-06/07; thêm ca `"01"`, `" 1"`, `true`, `[1]`; chạy `npm test` đầy đủ |
| DEF-01, nếu sửa luôn `toInt` dùng chung | **Bắt buộc** chạy 47 test `regression-core`. Thêm test cho `X-Demo-User-Id: 1abc` → 401, `/api/appointments/1abc/cancel` → 404, `slotId: "1x"` → 400 |
| DEF-02 | Chạy lại API-08/09/10; thêm ca biên `2147483647` (404) và `2147483648` (404/400) |
| DEF-03 | Test: lỗi 500 trả thông điệp chung; log vẫn ghi chi tiết. Chạy lại toàn bộ `npm test`, vì handler dùng chung |
| DEF-04 | Test migration trên DB có schema cũ: migrate phải sửa schema hoặc dừng với thông báo rõ. Chạy INT-12 |

## 6. Open Issues

- OQ-QA-01 (INT-04): mục chờ vẫn trỏ tới lịch đã hủy. Cần quyết định nghiệp vụ trước T04/T05.
- OQ-QA-02 (INT-06): đặt trực tiếp không đóng mục chờ. Cần chốt trước T04.
- OQ-QA-03: biên ngày theo múi giờ DB (UTC) và giờ bệnh viện (UTC+7) chưa được kiểm thử.
- AC-01.7 chưa kiểm thử được, chờ T04.

<!-- VONG-2 -->

---

# Vòng 2 (08/12/2026): Test Analysis

- Tổng: QA 38/38, `npm test` 128/128, lint sạch.
- DEF-01 → DEF-04: **đã đóng**.
- Không phát hiện defect mới qua test. Review code ghi 6 điểm Minor (RV-11…16), chưa có test tái hiện cho RV-11.
- OQ-QA-01 và OQ-QA-02 đang chạy theo mặc định B6, B7, chờ nhóm chốt. OQ-QA-03 (múi giờ) còn mở.
- **Hạn chế của kết quả:** test và code do cùng một AI viết, nên có thể cùng hiểu sai một yêu cầu. Nhóm nên tự đi tay luồng demo và đối chiếu AC.
