# ComponentDesign.md — Bước 4: Structural View (Option B)

Nguyên tắc: Reuse → Extend → New; route mỏng, service giữ nghiệp vụ và transaction, repository chỉ SQL (ADR-006). Cột **Giai đoạn**: MVP = phục vụ US Must; Sau = Should/Could.

## 1. Component

| Component | Loại | Responsibility | Liên quan | Requirement / Rule | Giai đoạn |
| --- | --- | --- | --- | --- | --- |
| `demoAuth`, `requireRole` | Reuse | Xác thực, phân vai trò | route mới | BR-12, AC-01.6 | MVP |
| `pool.getClient/query`, `httpError`, `validate` | Reuse | Transaction, lỗi, kiểm đầu vào | service mới | AC-01.4 | MVP |
| `appointmentService.cancelAppointment` | Extend | Sau khi slot về `available`, gọi `offerService.matchSlot(client, slotId)` trong cùng transaction | `offerService` | US-06, AC-06.1 | MVP |
| `appointmentService.bookAppointment` | Extend | Sau khi khóa slot: nếu có offer mở → 409 "Khung giờ đang được giữ cho bệnh nhân trong danh sách chờ" | `offerRepository` | AC-06.6, BR-03 | MVP |
| `slotService.createSlot` | Extend | Bọc transaction; sau khi tạo slot gọi `matchSlot` | `offerService` | Q13, I-12 | MVP |
| `slotService.updateSlot` | Extend | Bọc transaction, khóa slot. Mở lại → `matchSlot`. Chặn (`booked`) khi có offer mở → offer `unavailable` + báo bệnh nhân. Đổi giờ khi có offer mở → 409 (**Cần xác nhận**) | `offerService` | BR-11, Q18, I-13 | MVP |
| `waitlistService` | **New** | Đăng ký (kiểm hợp lệ, chống trùng, giới hạn), rút, xem; sau khi tạo mục chờ gọi `matchEntry` | `waitlistRepository`, `offerService` | US-01, US-02; AC-01.x; I-14 | MVP (đăng ký hộ: Sau) |
| `offerService` | **New** | `matchSlot`, `matchEntry`, `accept`, `decline`, `expire`, `cancelByStaff`; chọn người kế tiếp; tuân thủ thứ tự khóa D3 | repositories, `notificationRepository` | US-03, US-04, US-06; AC-03.x, AC-06.x | MVP (`cancelByStaff`: Sau) |
| Hàm chọn ứng viên (trong `offerService`) | **New** | Điều kiện: cùng bác sĩ; ngày slot trong khoảng chờ; loại khám khớp nếu có; slot chưa qua ngưỡng (Q14); bệnh nhân không có lịch hoạt động trùng giờ, trừ lịch đang muốn đổi (BR-02); không có offer mở; chưa từng từ chối/hết hạn với slot này. Thứ tự theo thời điểm đăng ký (PR-04, **Cần xác nhận** Q1) | `waitlistRepository` | AC-06.1, 06.2, 06.8 | MVP |
| `offerSweeper` | **New** | `runSweepOnce()`: lấy offer quá hạn `FOR UPDATE SKIP LOCKED`, gọi `expire`. `startSweeper()` gọi định kỳ, chỉ trong `start()` khi `WAITLIST_ENABLED=true` | `offerService` | AC-06.5 | MVP |
| `waitlistRepository`, `offerRepository`, `notificationRepository` | **New** | SQL cho bảng mới; nhận `client` khi trong transaction | — | — | MVP |
| `slotRepository` | Extend | `listAvailable`, `listAvailableByDoctor` loại slot có offer mở; thêm `findActiveOverlapping(client, patientId, slotId, excludeAppointmentId)` | — | AC-06.6, BR-02 | MVP |
| `doctorRepository.searchDoctors` | Extend | `availableSlots` không đếm slot có offer mở | — | Hiển thị đúng | MVP |
| `waitlist.routes`, `offers.routes`, `notifications.routes` | **New** | Route mỏng theo khuôn hiện có | — | xem `ApiEventCatalogue.md` | MVP |
| `patients` route (staff) | **New** | Liệt kê bệnh nhân tối thiểu (id, tên) để đăng ký hộ | `patientRepository` (mới) | US-08, Q16 | Sau |
| `server.js` | Extend | Gắn route; error handler ánh xạ `23505` → 409; gọi `startSweeper()` trong `start()` | — | ADR-004, D5 | MVP |
| `migrate.js` | Extend | Thêm 3 bảng + index, `IF NOT EXISTS` | — | — | MVP |
| `patient.js`, `api.js`, `index.html` | Extend | Thẻ "Danh sách chờ", "Đề xuất cho tôi" (đồng hồ đếm hạn, Chấp nhận/Từ chối), số thông báo chưa đọc | — | US-01…05 | MVP |
| `staff.js` | Extend | Xem danh sách chờ và offer; hủy offer; đăng ký hộ | — | US-07, US-08 | Sau |

**Cố ý không tạo:** broker, dịch vụ riêng, outbox/retry, bảng nhật ký, vai trò Doctor/Admin, kênh SMS/email (PRD §3, D6, D7).

## 2. Phụ thuộc giữa module

- `appointmentService` → `offerService` và `slotService` → `offerService` là **service gọi service**, lệch nhẹ ADR-006. Lý do: ghép phải chạy trong cùng transaction với việc giải phóng slot. Ghi thành ADR-010 (`ADR-drafts.md`).
- `offerService` chỉ dùng **repository** của appointment/slot, không gọi ngược `appointmentService`, để tránh vòng phụ thuộc.

```mermaid
flowchart LR
  UI[patient.js / staff.js] --> R[routes]
  R --> AS[appointmentService*]
  R --> SS[slotService*]
  R --> WS[waitlistService]
  R --> OS[offerService]
  AS -->|matchSlot, cùng transaction| OS
  SS -->|matchSlot, cùng transaction| OS
  WS -->|matchEntry, cùng transaction| OS
  SW[offerSweeper] --> OS
  OS --> REPO[repositories]
  AS --> REPO
  SS --> REPO
  WS --> REPO
  REPO --> DB[(PostgreSQL)]
```
`*` = Extend
