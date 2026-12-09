# coding-log.md — Bước 2: AI-Assisted Coding

> Repo: `Repos/MedBook-Case-Study-Base`, làm trên working tree, **không commit/push**.
> Đầu vào đã tận dụng từ WB-2: `Activity2/DataModel.md` (SQL 3 bảng, nguyên văn), `ComponentDesign.md` (phân rã component), `ApiEventCatalogue.md` (endpoint, thông điệp lỗi, biến môi trường), `Activity1/AcceptanceCriteria.md` (AC-01.x), `TestAndSeedPlan.md` (quy ước test).

## 1. Coding task đã thực hiện

**T01 + T02 + T03:** Nền dữ liệu waitlist và Đăng ký danh sách chờ (US-01, US-02). Xem `task-plan.md` và `development-context.md`.

### Tóm tắt trước khi code (theo prompt Bước 2)
- **Tái sử dụng:** `demoAuth`, `requireRole`, `getClient`/`query`, `httpError`, `toInt`/`required`, `appointmentRepository.findDetailedById`, khuôn route/transaction của `appointmentService`.
- **Mở rộng:** `migrate.js`, `doctorRepository` (thêm `findById`), `server.js`.
- **Tạo mới:** 3 repository, `waitlistService`, `waitlist.routes`, middleware cờ tính năng.
- **Giả định:** A1–A6 trong `development-context.md` §9, dùng giá trị mặc định đề xuất ở WB-2.

## 2. Các file đã thay đổi

| File | Loại | Nội dung |
|---|---|---|
| `src/db/migrate.js` | Extend | Thêm `waitlist_entries`, `slot_offers`, `notifications` và 6 index (gồm 3 partial unique). Tất cả `IF NOT EXISTS`, bảng cũ không đổi |
| `src/repositories/waitlistRepository.js` | New | `currentDate`, `lockPatient` (`FOR NO KEY UPDATE`), `countOpenByPatient`, `findOpenByPatientAndDoctor`, `create`, `findDetailedById`, `listByPatient`, `findForUpdate`, `close` |
| `src/repositories/offerRepository.js` | New | `createOpen` (`ON CONFLICT DO NOTHING` → `null`), `findDetailedById`, `listByPatient`, `findOpenByEntryForUpdate`, `resolve` |
| `src/repositories/notificationRepository.js` | New | `create` (nhận `client`), `listByUser({ unreadOnly })`, `markRead(id, userId)` |
| `src/repositories/doctorRepository.js` | Extend | `findById` |
| `src/services/waitlistService.js` | New | `parseRegistrationInput` (thuần, không cần DB), `maxOpenEntries`, `registerToWaitlist`, `listMyWaitlist`, `cancelWaitlistEntry` |
| `src/middleware/requireWaitlistEnabled.js` | New | `WAITLIST_ENABLED !== "true"` thì trả 404 "Không tìm thấy API" |
| `src/routes/waitlist.routes.js` | New | `POST /api/waitlist` (201), `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel` |
| `server.js` | Extend | Gắn route; error handler đổi lỗi PostgreSQL `23505` (không kèm `statusCode`) thành 409 "Dữ liệu bị trùng, vui lòng thử lại" |
| `.env.example`, `docker-compose.yml` | Config | `WAITLIST_ENABLED` (mặc định false; compose demo đặt true), `WAITLIST_MAX_OPEN_ENTRIES=3` |
| `README.md`, `doc/data-model.md` | Doc | Bảng API mới, biến môi trường, mục 10 mô tả 3 bảng mới |
| `tests/helpers/testServer.js`, `tests/waitlist*.test.js` | Test | Xem `unit-test-report.md` |

Không sửa `tests/regression-core.test.js`, `.github/workflows/ci.yml`, các API cũ hay UI.

## 3. Business Rules / AC đã hiện thực

| Rule / AC | Cách hiện thực |
|---|---|
| AC-01.1 | Tạo mục `waiting`, ghi `created_at`, `created_by`. Response 201 kèm `offer: null` |
| AC-01.2 | `currentAppointmentId` phải tồn tại (404), thuộc bệnh nhân (403), đang `booked/confirmed` (409), cùng bác sĩ (400). Lịch cũ không bị đổi |
| AC-01.3 | Kiểm tra trước trong transaction, có thêm unique index một phần làm lưới an toàn; `23505` → 409 "Bạn đã có mục chờ này" |
| AC-01.4 | Ngày phải `YYYY-MM-DD` và là ngày có thật; `dateTo ≥ dateFrom`; `dateFrom ≥ current_date` của DB → 400 "Khoảng ngày không hợp lệ". Bác sĩ không tồn tại → 404 "Không tìm thấy bác sĩ"; `type` sai → 400 |
| AC-01.5 | Đếm mục mở sau khi khóa hàng `patients` → 409 "Đã đạt số mục chờ tối đa (N)" |
| AC-01.6 | `requireRole("patient")` → staff 403; thiếu header → 401 |
| US-02 | Xem danh sách của mình; rút mục chờ → `removed` + `closed_at`; không phải của mình → 403; đã kết thúc → 409 "Mục chờ đã kết thúc"; nếu mục đang `offered` thì offer mở được đổi thành `cancelled` trong cùng transaction (khóa theo thứ tự D3: offer → mục chờ) |
| BR-12, SR-02, SR-04 | Chỉ patient; chỉ thấy dữ liệu của mình; giới hạn + chống trùng |
| Rollback (DesignContext) | Cờ `WAITLIST_ENABLED` |

## 4. Giả định đã dùng (chờ Human xác nhận)

A1 trùng = theo bác sĩ · A2 chặn `dateFrom` < hôm nay · A3 các lỗi khi liên kết lịch hiện có (thông điệp mới, không có trong catalogue) · A4 không giới hạn độ dài khoảng ngày · A5 N = 3 · A6 bật cờ trong `docker-compose.yml`.

## 5. Nội dung còn lại (ngoài phạm vi)

- AC-01.7: tạo offer ngay khi đăng ký (T04). Hiện tại `offer` luôn là `null`.
- Khi rút mục chờ đang `offered`, slot vừa được giải phóng chưa được ghép cho người kế tiếp (`SlotAvailable` → `matchSlot`, T04).
- Engine ghép, accept/decline, sweeper, API thông báo, UI, màn hình staff, đăng ký hộ (T04–T10).
- `offerRepository` và `notificationRepository` mới chỉ có hàm nền, đã test ở mức dữ liệu; chưa có service dùng.
- Cập nhật `doc/prod.md`, `doc/backend-flows.md`, ADR-008…010: để tới khi làm T04–T06, vì các ADR đó mô tả engine.
