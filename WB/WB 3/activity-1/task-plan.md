# task-plan.md — Bước 0: Task Planning và Decomposition

> Feature: **Dynamic Appointment Rescheduling & Waiting List Management** (MedBook).
> Đầu vào: kết quả WB-2 của nhóm (Activity 1: `UserStories.md`, `AcceptanceCriteria.md`, `BusinessRules.md`, `PrioritizedBacklog.md`; Activity 2: `DataModel.md`, `ComponentDesign.md`, `ApiEventCatalogue.md`, `ADR-drafts.md`, `TestAndSeedPlan.md`), cộng với source code hiện có của repo.
> Lưu ý: workbook nhắc tới file `spec/waitlist-feature.md`, nhưng file này không có trong repo hay thư mục bài nộp. Vì vậy bộ tài liệu WB-2 nêu trên được dùng làm **AI-Ready Specification Package**, và mã US/AC/BR theo đúng bộ đó.
> Bước này **không sinh mã nguồn**.

## 1. Danh sách Coding Tasks

| ID | Task | Mục tiêu | US / AC | Thành phần bị ảnh hưởng | Phụ thuộc | Ưu tiên | Độ phức tạp |
|---|---|---|---|---|---|---|---|
| T01 | Migration dữ liệu waitlist | Thêm 3 bảng `waitlist_entries`, `slot_offers`, `notifications` cùng index, theo `DataModel.md`, idempotent (`IF NOT EXISTS`) | Nền cho US-01…06 | Database (`src/db/migrate.js`) | — | Must | Low |
| T02 | Repository cho bảng mới | `waitlistRepository`, `offerRepository`, `notificationRepository` (chỉ SQL, nhận `client` khi chạy trong transaction) | Nền | Repository | T01 | Must | Low |
| T03 | Đăng ký / xem / rút mục chờ | `POST /api/waitlist`, `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel`; kiểm tra dữ liệu, chống trùng, giới hạn số mục, phân quyền; cờ `WAITLIST_ENABLED` | US-01 (AC-01.1–01.6), US-02 | Service, Route, Middleware, `server.js` | T01, T02 | Must | Medium |
| T04 | Engine ghép slot ↔ người chờ | `offerService.matchSlot` / `matchEntry`; chọn ứng viên FIFO, cùng bác sĩ, ngày nằm trong khoảng chờ, không trùng giờ | US-06 (AC-06.1–06.3, 06.7, 06.8), AC-01.7 | Service, Repository | T02 | Must | High |
| T05 | Gắn engine vào luồng cũ | Hủy lịch, tạo slot, mở lại/chặn/đổi giờ slot gọi `matchSlot`; đặt trực tiếp slot đang giữ trả 409; ẩn slot đang giữ khỏi danh sách | AC-06.6, 06.9–06.13 | `appointmentService`, `slotService`, `slotRepository`, `doctorRepository` | T04 | Must | High |
| T06 | Chấp nhận / từ chối offer | `GET /my-offers`, `POST /offers/:id/accept`, `POST /offers/:id/decline`; accept chạy trong một transaction | US-03 (AC-03.1–03.10), US-04 | Service, Route | T04 | Must | High |
| T07 | Sweeper hết hạn offer | `runSweepOnce` / `startSweeper` dùng `FOR UPDATE SKIP LOCKED` | AC-06.5, AC-03.4 | `offerSweeper`, `server.js` | T04 | Must | Medium |
| T08 | Thông báo trong ứng dụng | Ghi thông báo; `GET /api/notifications`, `POST /api/notifications/:id/read` | US-05 | Service, Route | T01, T04/T06 | Should | Medium |
| T09 | UI bệnh nhân | Thẻ "Danh sách chờ", "Đề xuất cho tôi", badge thông báo | US-01…05 | `public/js/*`, `index.html` | T03, T06, T08 | Should | Medium |
| T10 | Màn hình nhân viên | Xem danh sách chờ/offer, hủy offer, đăng ký hộ | US-07, US-08 | `staff.js`, route staff | T03, T04 | Should (sau MVP) | Medium |

## 2. Dependency

```mermaid
flowchart LR
  T01 --> T02 --> T03
  T02 --> T04 --> T05
  T04 --> T06 --> T09
  T04 --> T07
  T01 --> T08 --> T09
  T03 --> T09
  T03 --> T10
  T04 --> T10
```

## 3. Coding Task được lựa chọn

**T01 + T02 + T03**, gọi chung là *"Nền dữ liệu waitlist và Đăng ký danh sách chờ (US-01, US-02)"*.

Lý do chọn:
- Đây là một lát cắt dọc hoàn chỉnh (DB → repository → service → API → test), làm được độc lập, không đụng vào luồng đặt/hủy lịch hiện có. Nhờ vậy rủi ro regression thấp.
- US-01 là **Must** trong `PrioritizedBacklog.md` và là nguồn dữ liệu cho mọi task sau (T04–T10).
- AC-01.1–01.6 đã đủ rõ để viết unit test theo hành vi.
- Phạm vi vừa thời lượng workshop.

**Ngoài phạm vi (có chủ đích):**
- AC-01.7 (tạo offer ngay khi đăng ký) thuộc T04. Response trả `offer: null` để giữ đúng hình dạng hợp đồng API.
- Đăng ký hộ bởi nhân viên (US-08), UI (T09), thông báo (T08).
- T02 chỉ dựng các hàm repository nền cho `slot_offers` và `notifications`; logic dùng chúng thuộc T04–T08.

## 4. Human Review (Bước 0)

| Câu hỏi | Nhận định |
|---|---|
| Feature đã được phân rã hợp lý chưa? | Có. Mỗi task tương ứng một khối trong `ComponentDesign.md` |
| Mỗi task có phạm vi rõ và làm độc lập được không? | Có, trong giới hạn của thứ tự phụ thuộc ở mục 2 |
| Dependency đúng chưa? | Đúng theo luồng dữ liệu: bảng → repository → service |
| Task được chọn có phù hợp thời lượng không? | Phù hợp; T04–T06 có độ phức tạp cao, nên để workshop sau |
| Có bám US/AC không? | US-01 (AC-01.1–01.6), US-02 |
| Có task nào ngoài phạm vi feature không? | Không |
| Nhóm đã thống nhất task chưa? | **Đã chốt: T01 → T03** (theo xác nhận của người dùng) |
