# task-plan.md — Bước 0: Task Planning và Decomposition

> Feature: **Dynamic Appointment Rescheduling & Waiting List Management** (MedBook).
> Đầu vào: kết quả WB-2 của nhóm (Activity 1: `UserStories.md`, `AcceptanceCriteria.md`, `BusinessRules.md`, `PrioritizedBacklog.md`; Activity 2: `DataModel.md`, `ComponentDesign.md`, `ApiEventCatalogue.md`, `ADR-drafts.md`, `TestAndSeedPlan.md`), cộng với source code hiện có của repo.
> Workbook nhắc tới `spec/waitlist-feature.md`, nhưng file này không có trong repo hay thư mục bài nộp. Vì vậy bộ WB-2 nêu trên được dùng làm **AI-Ready Specification Package**; mã US/AC/BR theo đúng bộ đó.
> Bước này **không sinh mã nguồn**.
> Phân rã theo **chức năng** (F01–F09, người dùng nhìn thấy được). Mã T01–T10 là đơn vị hiện thực kỹ thuật, dùng ở các tài liệu sau (`coding-log`, `unit-test-report`).

## 1. Phân rã theo chức năng

| ID | Chức năng | Mục tiêu | US / AC | BR liên quan | Phụ thuộc | Ưu tiên | Độ phức tạp | Hiện thực bằng |
|---|---|---|---|---|---|---|---|---|
| F01 | Đăng ký vào danh sách chờ | Bệnh nhân chọn bác sĩ và khoảng ngày để được báo khi có slot sớm hơn | US-01; AC-01.1–01.6 (01.7 sau) | BR-12 | — | Must | Medium | T01, T02, T03 |
| F02 | Xem và rút mục chờ | Bệnh nhân xem các mục chờ của mình và rút khi không cần | US-02 | BR-09, BR-12 | F01 | Must | Low | T03 |
| F03 | Tự ghép slot trống với người chờ | Khi có slot trống (hủy lịch, tạo slot, mở lại slot), chọn người chờ phù hợp theo thứ tự đăng ký và tạo đề xuất | US-06; AC-06.1–06.3, 06.7, 06.8 | BR-02, BR-03 | F01 | Must | High | T04 |
| F04 | Chấp nhận đề xuất | Bệnh nhân nhận slot; lịch mới tạo và lịch cũ hủy trong một giao dịch | US-03; AC-03.1–03.10 | BR-03, BR-07, BR-08 | F03 | Must | High | T06 |
| F05 | Từ chối đề xuất | Bệnh nhân từ chối, lịch cũ giữ nguyên, slot chuyển cho người kế tiếp | US-04; AC-06.4 | BR-08 | F03 | Must | Medium | T06 |
| F06 | Đề xuất tự hết hạn | Quá 15 phút không phản hồi thì đề xuất hết hạn và slot chuyển cho người kế tiếp | AC-06.5, AC-03.4 | BR-03 | F03 | Must | Medium | T07 |
| F07 | Bảo vệ slot đang được giữ | Slot đang có đề xuất không đặt trực tiếp được (409), không hiện cho người khác; nhân viên chặn hoặc đổi giờ slot thì xử lý đúng | AC-06.6, 06.9–06.13 | BR-03, BR-07, BR-11 | F03 | Must | High | T05 |
| F08 | Thông báo trong ứng dụng | Bệnh nhân được báo khi có đề xuất, hết hạn, đặt thành công | US-05 | — | F04, F05, F06 | Should | Medium | T08 |
| F09 | Màn hình nhân viên | Xem danh sách chờ và đề xuất, hủy đề xuất, đăng ký hộ | US-07, US-08 | BR-09, BR-12 | F01, F03 | Should (sau MVP) | Medium | T10 |

Giao diện bệnh nhân (thẻ "Danh sách chờ", "Đề xuất cho tôi", badge thông báo) là T09, phục vụ F01, F02, F04, F05, F08.

## 2. Dependency

```mermaid
flowchart LR
  F01 --> F02
  F01 --> F03
  F03 --> F04
  F03 --> F05
  F03 --> F06
  F03 --> F07
  F04 --> F08
  F05 --> F08
  F06 --> F08
  F01 --> F09
  F03 --> F09
```

F03 là chức năng trung tâm: không có đề xuất thì F04–F07 không có gì để xử lý. F08 cần kết quả của F04, F05, F06.

## 3. Chức năng được lựa chọn

| Đợt | Ngày | Chức năng | Kết quả |
|---|---|---|---|
| 1 | 02/12 | F01 + F02: đăng ký, xem, rút mục chờ (US-01, US-02) | Làm xong, kiểm chứng qua API |
| 2 | 08/12 | Mở rộng F03 → F08: ghép slot, chấp nhận, từ chối, hết hạn, bảo vệ slot, thông báo | Làm xong; regression cũ 47/47, `npm test` 128/128, QA 38/38 |
| — | — | F09: màn hình nhân viên | Chưa làm |

**Vì sao chọn F01 + F02 trước:**
- Lát cắt dọc hoàn chỉnh (DB → repository → service → API → test), làm độc lập, không đụng vào luồng đặt/hủy lịch hiện có, rủi ro regression thấp.
- US-01 là **Must** trong `PrioritizedBacklog.md` và là nguồn dữ liệu cho mọi chức năng sau.
- AC-01.1–01.6 đủ rõ để viết unit test theo hành vi.

**Vì sao mở rộng sang F03–F08:** chức năng phải chạy trọn vòng. Có đề xuất thì phải có chấp nhận, từ chối, hết hạn thì vòng lặp mới đóng. Chỉ làm F01–F02 thì tính năng chưa có giá trị với người dùng.

**Lệch so với nguyên tắc "mỗi lần một task":** đợt 2 gộp nhiều chức năng. Rủi ro được giảm bằng cờ `WAITLIST_ENABLED` (tắt cờ thì hệ thống chạy như bản cũ), thứ tự khóa cố định, và chạy lại toàn bộ regression.

**Ngoài phạm vi (có chủ đích):**
- F09 và các AC chưa được stakeholder phê duyệt (AC-06.9–06.13, 01.7, 03.9–03.10 còn **[Cần xác nhận]**).
- Vị trí trong hàng chờ (Q16, Could).

## 4. Human Review (Bước 0)

| Câu hỏi | Nhận định |
|---|---|
| Feature đã được phân rã hợp lý chưa? | Có. Mỗi chức năng là một hành vi người dùng nhìn thấy, gắn US và AC |
| Mỗi chức năng có phạm vi rõ và làm độc lập được không? | Có, trong giới hạn thứ tự phụ thuộc ở mục 2 |
| Dependency đúng chưa? | Đúng theo luồng nghiệp vụ: đăng ký → ghép → xử lý đề xuất → thông báo |
| Phạm vi đã chọn có phù hợp thời lượng không? | Đợt 1 phù hợp. Đợt 2 lớn hơn nguyên tắc một task, đã nêu ở mục 3 và có biện pháp giảm rủi ro |
| Có bám US/AC/BR không? | Có, mỗi chức năng ghi rõ US, AC và BR ở mục 1 |
| Có chức năng nào ngoài phạm vi feature không? | Không |
| Nhóm đã thống nhất chưa? | **Đã chốt: F01 + F02 (02/12), mở rộng F03–F08 (08/12)**. Nhóm cần xác nhận lại trước khi nộp |

## 5. Đối chiếu với đơn vị hiện thực kỹ thuật

| ID | Đơn vị hiện thực | Mục tiêu | Thành phần | Phụ thuộc | Chức năng |
|---|---|---|---|---|---|
| T01 | Migration dữ liệu waitlist | 3 bảng `waitlist_entries`, `slot_offers`, `notifications` cùng index, idempotent | Database (`src/db/migrate.js`) | — | F01 |
| T02 | Repository cho bảng mới | `waitlistRepository`, `offerRepository`, `notificationRepository` (chỉ SQL, nhận `client` khi trong transaction) | Repository | T01 | F01, F03, F08 |
| T03 | Đăng ký / xem / rút mục chờ | `POST /api/waitlist`, `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel`; cờ `WAITLIST_ENABLED` | Service, Route, Middleware, `server.js` | T01, T02 | F01, F02 |
| T04 | Engine ghép slot ↔ người chờ | `offerService.matchSlot` / `matchEntry`; FIFO, cùng bác sĩ, ngày trong khoảng chờ, không trùng giờ | Service, Repository | T02 | F03 |
| T05 | Gắn engine vào luồng cũ | Hủy lịch, tạo slot, mở lại/chặn/đổi giờ slot gọi `matchSlot`; đặt trực tiếp slot đang giữ trả 409; ẩn slot đang giữ | `appointmentService`, `slotService`, `slotRepository`, `doctorRepository` | T04 | F07 |
| T06 | Chấp nhận / từ chối offer | `GET /my-offers`, `POST /offers/:id/accept`, `POST /offers/:id/decline`; accept trong một transaction | Service, Route | T04 | F04, F05 |
| T07 | Sweeper hết hạn offer | `runSweepOnce` / `startSweeper` dùng `FOR UPDATE SKIP LOCKED` | `offerSweeper`, `server.js` | T04 | F06 |
| T08 | Thông báo trong ứng dụng | Ghi thông báo; `GET /api/notifications`, `POST /api/notifications/:id/read` | Service, Route | T01, T04, T06 | F08 |
| T09 | UI bệnh nhân | Thẻ "Danh sách chờ", "Đề xuất cho tôi", badge thông báo | `public/js/*`, `index.html` | T03, T06, T08 | F01, F02, F04, F05, F08 |
| T10 | Màn hình nhân viên | Xem danh sách chờ/offer, hủy offer, đăng ký hộ | `staff.js`, route staff | T03, T04 | F09 |
