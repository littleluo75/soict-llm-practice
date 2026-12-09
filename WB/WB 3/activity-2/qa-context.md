# qa-context.md — Bước 1: QA Context

> Nhóm đóng vai QA Team, nhận Development Package của Activity 1 (`task-plan.md`, `development-context.md`, `coding-log.md`, `unit-test-report.md`, `review-report.md`, `development-handoff.md`; API specification nằm ở `doc/waitlist-api.md`) và source code liên quan.
> Bước này chưa thiết kế test case. Chỗ nào thiếu căn cứ được đánh dấu **[Cần xác nhận]**.

## 1. Feature Summary

Feature *Dynamic Appointment Rescheduling & Waiting List Management*. Phần đã bàn giao là **T01–T03**: nền dữ liệu waitlist và API cho bệnh nhân đăng ký, xem, rút mục chờ (US-01, US-02).

- 3 endpoint: `POST /api/waitlist`, `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel`.
- 3 bảng mới: `waitlist_entries`, `slot_offers`, `notifications`. Chỉ `waitlist_entries` được dùng thật; `slot_offers` chỉ dùng khi rút một mục đang `offered`.
- Bật/tắt bằng `WAITLIST_ENABLED` (mặc định tắt; `docker-compose.yml` bật cho demo).
- Chưa có UI và chưa có engine ghép slot (T04). Vì vậy response luôn có `offer: null`.

## 2. QA Scope

| Trong phạm vi | Ngoài phạm vi (lý do) |
| --- | --- |
| Hợp đồng 3 API (status code, envelope `{data}`/`{error}`, thông điệp lỗi) | Engine ghép, offer, accept/decline, sweeper (T04–T07 chưa làm) |
| Validation dữ liệu vào, giá trị biên (A2, A4), giới hạn mục mở (A5), chống trùng (A1) | Thông báo (T08), UI (T09, T10) |
| Phân quyền: patient/staff/ẩn danh, quyền sở hữu mục chờ | Hiệu năng/tải lớn (chưa có NFR có số đo cho T01–T03) |
| Tích hợp với auth demo, lịch hẹn (confirm/cancel/book), slot | Bảo mật của chính cơ chế demo auth (ADR-002 đã chấp nhận) |
| Tính đồng thời: đăng ký song song, rút song song | |
| Cờ tính năng, migration chạy lại, không regression luồng cũ | |

## 3. Components Under Test

| Thành phần | File | Vai trò trong QA |
| --- | --- | --- |
| Route + middleware | `src/routes/waitlist.routes.js`, `src/middleware/requireWaitlistEnabled.js` | Điểm vào API, cờ tính năng, phân quyền |
| Service | `src/services/waitlistService.js` | Validation, A1/A2/A4/A5, khóa bệnh nhân, rút mục |
| Repository | `waitlistRepository`, `offerRepository` | SQL, khóa, trạng thái |
| Database | `src/db/migrate.js` | 3 bảng, exclusion constraint `no_overlapping_open_entries`, `btree_gist` |
| Luồng cũ bị chạm | `server.js` (map `23505`→409), `appointmentService` (cancel/confirm/book) | Integration point, regression |
| Tiện ích dùng chung | `src/utils/validate.js` (`toInt`), `authService` | Parse số nguyên đầu vào |

## 4. Critical Business Rules

| ID | Quy tắc | Nguồn |
| --- | --- | --- |
| A1 | Trùng = cùng bệnh nhân + cùng bác sĩ + khoảng ngày giao nhau (kể cả chung 1 ngày) với mục đang mở → 409 | `doc/waitlist-api.md` §2 |
| A2 | Chỉ từ chối khi `dateTo` < hôm nay (theo DB) | `doc/waitlist-api.md` §2 |
| A4 | Khoảng tối đa 7 ngày, tính cả hai đầu | `doc/waitlist-api.md` §2 |
| A5 | Tối đa 3 mục mở / bệnh nhân | `doc/waitlist-api.md` §2 |
| AC-01.2 | `currentAppointmentId` phải là lịch `booked`/`confirmed` của chính mình, cùng bác sĩ; lịch giữ nguyên | `doc/waitlist-api.md` §2 |
| BR-09 | Bệnh nhân chỉ thao tác dữ liệu của mình; staff không dùng API của patient | BusinessRules hiện có |
| BR hiện có | Một slot tối đa một lịch hoạt động; `cancelled` là trạng thái cuối | Đề bài |

## 5. Acceptance Criteria to Verify

AC-01.1 (đăng ký thành công), AC-01.2 (liên kết lịch hiện có), AC-01.3 (chống trùng), AC-01.4 (dữ liệu sai), AC-01.5 (giới hạn mục mở), AC-01.6 (phân quyền), US-02 (xem/rút mục chờ).
AC-01.7 (offer ngay khi đã có slot trống) **không kiểm được**, vì thuộc T04. QA chỉ xác nhận hành vi hiện tại là `offer: null`.

## 6. High-Risk Areas (ưu tiên kiểm thử)

| # | Rủi ro | Vì sao ưu tiên |
| --- | --- | --- |
| R1 | Đăng ký song song vượt giới hạn A5 hoặc tạo bản trùng A1 | Race condition; unit test chỉ thử 2 request song song |
| R2 | Dữ liệu vào "lạ" (chuỗi lẫn số, số thập phân, số rất lớn) | `toInt` dùng `parseInt`, dễ chấp nhận sai hoặc ném lỗi DB → 500 |
| R3 | Rò rỉ quyền: staff/ẩn danh/bệnh nhân khác | Dữ liệu y tế |
| R4 | Tương tác với luồng hủy/xác nhận/đặt lịch cũ | Điểm tích hợp; spec chưa nói rõ khi lịch liên kết bị hủy **[Cần xác nhận]** |
| R5 | Migration/cờ tính năng trên môi trường đã có dữ liệu | Rollback dựa vào cờ; migration dùng `IF NOT EXISTS` |

## 7. Recommended Testing Strategy

| Loại | Chọn? | Lý do |
| --- | --- | --- |
| **API Testing** (hộp đen qua HTTP) | **Có** | Feature hiện chỉ lộ ra qua API; kiểm hợp đồng, validation, phân quyền |
| **Integration Testing** (API + PostgreSQL thật + luồng cũ) | **Có** | Rủi ro chính nằm ở đồng thời, constraint DB và điểm chạm với luồng lịch hẹn |
| End-to-End qua UI | Không | Chưa có UI waitlist (T09). Thay bằng một luồng E2E mức API (login → đăng ký → xem → rút) và smoke trên môi trường Docker |

Framework: `node:test` + `fetch`, dùng lại `tests/helpers/testServer.js`. Chạy trên **database QA riêng** (`medbook_qa`) để không ghi đè dữ liệu demo.

## 8. Open Questions

| ID | Câu hỏi | Ảnh hưởng |
| --- | --- | --- |
| OQ-QA-01 | Lịch hiện tại đã liên kết bị hủy thì mục chờ xử lý thế nào (giữ, gỡ liên kết, hay đóng)? | Expected result của INT-04 |
| OQ-QA-02 | Bệnh nhân tự đặt được lịch với bác sĩ đang chờ thì mục chờ có tự đóng không? | Expected result của INT-06; liên quan T04 |
| OQ-QA-03 | "Hôm nay" theo múi giờ nào (DB đang UTC, bệnh viện UTC+7)? | Biên A2 trong khung 00:00–07:00 giờ VN (RV-08, K-07) |

<!-- VONG-2 -->

---

# Vòng 2 (08/12/2026): QA Context cho T04–T09

- **Phạm vi thêm:** engine ghép, đề xuất, chấp nhận/từ chối, hết hạn, thông báo, thay đổi hành vi API cũ, kiểm lại DEF-01…04.
- **Ngoài phạm vi:** T10, hiệu năng/tải, múi giờ biên.
- **Expected result:** `doc/waitlist-api.md` §4–7, AC-03.x, AC-06.x. Những chỗ dựa trên B1–B10 chưa được nhóm chốt nên expected còn là **[Cần xác nhận]**.
- **Rủi ro ưu tiên:** đặt trùng khi thao tác đồng thời; bệnh nhân thao tác offer của người khác; hỏng đặt/hủy lịch cũ; lộ dữ liệu trong thông báo.
- **Chiến lược:** API + Integration trên PostgreSQL thật, regression toàn bộ, smoke trên Docker, xem tay luồng chính trên trình duyệt.
