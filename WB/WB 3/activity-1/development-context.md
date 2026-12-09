# development-context.md — Bước 1: Development Context (Task Context)

> **Coding task:** T01 + T02 + T03 — Nền dữ liệu waitlist và Đăng ký danh sách chờ
> - **Task objective:** Tạo schema và repository cho tính năng waitlist. Cho bệnh nhân đăng ký vào danh sách chờ, xem và rút mục chờ của mình qua API.
> - **Related User Story:** US-01 (Đăng ký chờ), US-02 (Xem/hủy mục chờ)
>
> Phạm vi của tài liệu: chỉ thông tin liên quan trực tiếp tới task, không có mã nguồn. Mục ghi **[Cần xác nhận]** là chỗ tài liệu đầu vào chưa đủ căn cứ.

## 1. Requirement, User Story, Acceptance Criteria

| Thông tin | Liên hệ với task | Cách sử dụng | Căn cứ |
|---|---|---|---|
| US-01: bệnh nhân đăng ký chờ một bác sĩ trong một khoảng ngày | Hành vi chính của `POST /api/waitlist` | Hiện thực đầy đủ | `UserStories.md` |
| US-02: xem và hủy mục chờ của mình | `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel` | Hiện thực phần xem + hủy. Phần "vị trí trong hàng chờ" **không làm** (Q16, Could) | `UserStories.md`, `PrioritizedBacklog.md` |
| AC-01.1 Happy path | Tạo mục `waiting`, có thời điểm đăng ký, thấy trong danh sách của mình | Test bắt buộc | `AcceptanceCriteria.md` |
| AC-01.2 Liên kết lịch hiện có | Trường `currentAppointmentId`; lịch cũ giữ nguyên | Lưu `current_appointment_id`, không đổi trạng thái lịch | `AcceptanceCriteria.md`, Q3 |
| AC-01.3 Trùng | Từ chối nếu đã có mục chờ mở | 409 "Bạn đã có mục chờ này" + unique index | `ApiEventCatalogue.md`, `DataModel.md` |
| AC-01.4 Dữ liệu sai | `dateTo < dateFrom`, ngày đã qua, bác sĩ không tồn tại | 400 "Khoảng ngày không hợp lệ" / 404 "Không tìm thấy bác sĩ" | `ApiEventCatalogue.md` |
| AC-01.5 Giới hạn | Tối đa N mục chờ mở | 409 "Đã đạt số mục chờ tối đa", nêu N; N = `WAITLIST_MAX_OPEN_ENTRIES` (mặc định 3) | Q15 |
| AC-01.6 Phân quyền | Nhân viên / chưa đăng nhập | 403 / 401 qua `requireRole("patient")`, `demoAuth` | BR-12 |
| AC-01.7 Offer ngay | **Ngoài phạm vi** (T04) | Response có `offer: null` | `ComponentDesign.md` |

## 2. Business Rules cần hiện thực

| Rule | Hiện thực trong task | Căn cứ |
|---|---|---|
| BR-12 chỉ có patient/staff | Chỉ role `patient` gọi 3 API mới | `BusinessRules.md` |
| BR-09 (tương tự) chỉ thao tác dữ liệu của mình | Hủy mục chờ của người khác → 403 | Quy ước `cancelAppointment` |
| Q15 (đề xuất mặc định) tối đa 3 mục chờ mở | Cấu hình được qua env | `ApiEventCatalogue.md` §4 |
| PR-05 ghi lại thay đổi trạng thái | `created_at`, `closed_at`, `created_by` | `DataModel.md` |
| SR-02 riêng tư | Bệnh nhân chỉ thấy mục chờ của mình; không lộ vị trí hàng chờ | `SecurityReliabilityReview.md` |
| SR-04 chống đăng ký hàng loạt | Giới hạn số mục + unique index | `SecurityReliabilityReview.md` |

## 3. Module / màn hình / UI

| Thành phần | Liên hệ | Dự kiến |
|---|---|---|
| `public/js/*`, `index.html` | UI thẻ "Danh sách chờ" | **Không làm** trong task (T09). Kiểm chứng bằng API/curl |

## 4. Service / API / utility tái sử dụng hoặc thay đổi

| Thành phần | Loại | Cách dùng | Căn cứ |
|---|---|---|---|
| `demoAuth`, `requireRole` | Reuse | Xác thực + phân vai trò | ADR-002, BR-12 |
| `pool.getClient`, `pool.query` | Reuse | Transaction khi đăng ký/hủy | ADR-004, ADR-006 |
| `httpError`, `toInt`, `required` | Reuse | Lỗi HTTP, chuẩn hóa đầu vào | `src/errors.js`, `src/utils/validate.js` |
| `appointmentRepository.findDetailedById` | Reuse | Kiểm tra `currentAppointmentId` (chủ sở hữu, bác sĩ, trạng thái) | AC-01.2 |
| `doctorRepository` | Extend | Thêm `findById` để kiểm tra bác sĩ tồn tại | AC-01.4 |
| `waitlistService` | New | `registerToWaitlist`, `listMyWaitlist`, `cancelWaitlistEntry` | `ComponentDesign.md` |
| `waitlist.routes.js` | New | Route mỏng theo khuôn `appointments.routes.js` | ADR-006 |
| Middleware cờ tính năng | New | `WAITLIST_ENABLED != "true"` thì API waitlist trả 404 | `ApiEventCatalogue.md` §4 |
| `server.js` | Extend | Gắn route; error handler đổi lỗi DB `23505` thành 409 | `ComponentDesign.md`, D5 |
| `migrate.js` | Extend | 3 bảng + index | `DataModel.md` §2 |

## 5. Data entity, DTO, trạng thái

| Entity / DTO | Nội dung | Căn cứ |
|---|---|---|
| `waitlist_entries` | `patient_id, doctor_id, date_from, date_to, type?, current_appointment_id?, status, miss_count, created_by, created_at, closed_at` | `DataModel.md` |
| Trạng thái mục chờ | `waiting`, `offered`, `fulfilled`, `removed`, `expired`. Mục "mở" = `waiting`/`offered`. Task chỉ tạo `waiting` và chuyển → `removed` | `StateTransition.md` |
| `slot_offers`, `notifications` | Tạo bảng + repository nền; chưa có luồng nghiệp vụ dùng | `DataModel.md` |
| Request `POST /api/waitlist` | `{ doctorId, dateFrom, dateTo, type?, currentAppointmentId? }`; ngày dạng `YYYY-MM-DD` | `ApiEventCatalogue.md` |
| Response | `{ data: entry }` dạng camelCase; đăng ký kèm `offer: null` | Quy ước `backend-flows.md` |
| Index `one_open_entry_per_patient_doctor` | Một mục chờ mở cho mỗi cặp (bệnh nhân, bác sĩ) | `DataModel.md` (AC-01.3) |

## 6. Source code cần xem xét

`server.js`, `src/db/migrate.js`, `src/db/seed.js` (`TRUNCATE … CASCADE` dọn luôn bảng mới), `src/routes/appointments.routes.js` (khuôn route), `src/services/appointmentService.js` (khuôn transaction), `src/repositories/appointmentRepository.js`, `src/repositories/doctorRepository.js`, `src/middleware/*`, `tests/regression-core.test.js` (không được sửa), `doc/backend-flows.md`, `doc/regression-testing.md`, `doc/cicd.md`.

## 7. Coding conventions và technical constraints

- Phân tầng Route → Service → Repository (ADR-006). Không dùng ORM, SQL viết tay (ADR-001).
- Response `{ data }`, lỗi `{ error: "<tiếng Việt>" }`, trường `camelCase`, hành động đổi trạng thái là `POST /:id/<hành động>`.
- ESLint: `semi`, `no-unused-vars`. CommonJS.
- Test bằng `node:test` trên DB thật, đặt ở file riêng (`tests/waitlist*.test.js`). **Không sửa `tests/regression-core.test.js`.**
- Bảng cũ không đổi (ADR-003, D1). Migration phải idempotent.
- Mốc ngày lấy theo DB (`current_date`), không theo đồng hồ Node.

## 8. Dependencies và technical risks

| Rủi ro | Ảnh hưởng | Xử lý dự kiến |
|---|---|---|
| Hai request đăng ký song song vượt giới hạn N | Vi phạm Q15 | Khóa hàng `patients` (`FOR NO KEY UPDATE`) trong transaction để tuần tự hóa theo bệnh nhân |
| Hai request trùng song song | Bản ghi trùng | Unique index một phần + ánh xạ `23505` → 409 |
| Khóa hàng `patients` va chạm với việc đặt lịch (FK) | Chậm hoặc deadlock | Dùng `NO KEY UPDATE` (không xung đột với `KEY SHARE` của FK) |
| Regression luồng cũ | Hỏng API cũ | Không đổi API cũ; chạy lại `regression-core` |
| Hủy mục chờ đang `offered` | Offer mồ côi | Hủy offer mở trong cùng transaction; việc ghép lại slot thuộc T04 |

## 9. Assumptions / câu hỏi cần Human xác nhận

| # | Nội dung | Mặc định đang dùng |
|---|---|---|
| A1 | "Trùng" (AC-01.3) theo bác sĩ hay theo bác sĩ + khoảng ngày? | Theo **bác sĩ** (đúng index trong `DataModel.md`) **[Cần xác nhận]** |
| A2 | Ngày đã qua: chặn `dateFrom < hôm nay` hay chỉ `dateTo < hôm nay`? | Chặn `dateFrom < hôm nay` **[Cần xác nhận]** |
| A3 | `currentAppointmentId` phải cùng bác sĩ, đang `booked/confirmed`, thuộc bệnh nhân? | Có: sai bác sĩ → 400, lịch không hoạt động → 409, không phải của mình → 403. Các thông điệp này không có trong catalogue **[Cần xác nhận]** |
| A4 | Có giới hạn độ dài khoảng ngày không? | Không giới hạn **[Cần xác nhận]** |
| A5 | Giá trị N (Q15) | 3, đổi qua `WAITLIST_MAX_OPEN_ENTRIES` **[Cần xác nhận]** |
| A6 | Bật cờ tính năng ở môi trường demo Docker? | Mặc định `false` trong code/`.env.example`; bật `true` trong `docker-compose.yml` để demo **[Cần xác nhận]** |

## 10. Human Review checklist (Bước 1)

- [x] Bám đúng task T01–T03, không lan sang engine ghép/accept
- [x] US/AC/BR liên quan đã liệt kê đủ
- [x] Ưu tiên tái sử dụng `demoAuth`, `requireRole`, `httpError`, `appointmentRepository`
- [x] DTO và trạng thái nhất quán với `DataModel.md` và `ApiEventCatalogue.md`
- [x] Coding convention khớp repo
- [ ] A1–A6 chờ nhóm xác nhận. Code dùng giá trị mặc định nên dễ đổi
