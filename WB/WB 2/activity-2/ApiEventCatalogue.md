# ApiEventCatalogue.md — API & Event Catalogue

Theo quy ước hiện có (`doc/backend-flows.md`): tiền tố `/api`; thành công `{ "data": ... }`; lỗi `{ "error": "<tiếng Việt>" }`; header `X-Demo-User-Id`; trường `camelCase`; hành động đổi trạng thái dùng `POST /:id/<hành động>`. Thông điệp lỗi dưới đây là đề xuất.

## 1. API mới

### MVP

| Method | Path | Vai trò | Request | Response `data` | Lỗi | US / AC |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/api/waitlist` | patient | `{ doctorId, dateFrom, dateTo, type?, currentAppointmentId? }` | mục chờ; kèm `offer` nếu được ghép ngay | 400 "Khoảng ngày không hợp lệ"; 404 "Không tìm thấy bác sĩ"; 409 "Bạn đã có mục chờ này"; 409 "Đã đạt số mục chờ tối đa" | US-01; AC-01.1–01.5 |
| GET | `/api/my-waitlist` | patient | — | mục chờ của mình | — | US-02 |
| POST | `/api/waitlist/:id/cancel` | patient (chủ) | `{}` | mục chờ `removed` | 403; 404; 409 "Mục chờ đã kết thúc" | US-02 |
| GET | `/api/my-offers` | patient | — | offer của mình, kèm slot, bác sĩ, `expiresAt` | — | US-03 |
| POST | `/api/offers/:id/accept` | patient (chủ) | `{}` | appointment mới | 403; 404; 409 "Đề xuất đã hết hạn"; 409 "Khung giờ không còn khả dụng"; 409 "Đề xuất đã được xử lý"; 409 "Trùng giờ với lịch khác của bạn" | US-03; AC-03.1–03.8 |
| POST | `/api/offers/:id/decline` | patient (chủ) | `{}` | offer `declined` | 403; 404; 409 | US-04; AC-03.3 |
| GET | `/api/notifications` | patient, staff | `?unread=true` | thông báo của mình | — | US-05 |
| POST | `/api/notifications/:id/read` | chủ thông báo | `{}` | thông báo | 403; 404 | US-05 |

### Sau MVP

| Method | Path | Vai trò | Mô tả | US |
| --- | --- | --- | --- | --- |
| POST | `/api/waitlist` (kèm `patientId`) | staff | Đăng ký hộ | US-08 |
| GET | `/api/waitlist?doctorId=&date=` | staff | Danh sách chờ | US-07 |
| GET | `/api/offers?slotId=&status=` | staff | Offer đang mở và lịch sử | US-07 |
| POST | `/api/offers/:id/cancel` | staff | Hủy offer, bắt buộc `reason` | US-08 |
| GET | `/api/patients?q=` | staff | Danh sách bệnh nhân tối thiểu (id, tên) để đăng ký hộ | US-08, Q16 |

## 2. API hiện có bị đổi hành vi (hợp đồng giữ nguyên)

| API | Thay đổi | Tương thích |
| --- | --- | --- |
| `POST /api/appointments` | Thêm 409 "Khung giờ đang được giữ cho bệnh nhân trong danh sách chờ" | Mã 409 đã có; thông điệp 409 cũ "Khung giờ đã được đặt" giữ nguyên (regression test kiểm thông điệp này) |
| `POST /api/appointments/:id/cancel` | Tác dụng phụ: có thể tạo offer | Response không đổi |
| `POST /api/slots` | Tác dụng phụ: có thể tạo offer | Response không đổi |
| `PUT /api/slots/:id` | Mở lại: có thể tạo offer. Chặn: hủy offer mở. Đổi giờ khi có offer mở: 409 (**Cần xác nhận**) | Thêm một lý do 409 |
| `GET /api/slots/available`, `GET /api/doctors/:id/slots` | Không trả slot đang có offer mở | Cùng hình dạng dữ liệu |
| `GET /api/doctors` | `availableSlots` không đếm slot đang có offer mở | Cùng hình dạng dữ liệu |
| Mọi API | Lỗi DB `23505` trả 409 "Dữ liệu bị trùng, vui lòng thử lại" thay vì 500 | Chỉ ảnh hưởng ca trước đây là lỗi 500 |

## 3. Event nội bộ

Không có broker. "Event" là lời gọi hàm trong cùng transaction; dấu vết nằm ở cột trạng thái và thời điểm (D7).

| Event | Phát từ | Xử lý |
| --- | --- | --- |
| `SlotAvailable(slotId)` | hủy lịch, mở lại slot, tạo slot, offer kết thúc mà slot còn trống, chấp nhận (slot cũ) | `offerService.matchSlot` |
| `EntryCreated(entryId)` | `waitlistService.create` | `offerService.matchEntry` |
| `OfferCreated` | `matchSlot`, `matchEntry` | ghi thông báo cho bệnh nhân |
| `OfferAccepted` | `accept` | thông báo xác nhận; `SlotAvailable(slot cũ)` |
| `OfferDeclined` / `OfferExpired` / `OfferCancelled` | `decline` / sweeper hoặc `accept` muộn / nhân viên | `SlotAvailable(slot)`; thông báo khi hết hạn |
| `OfferUnavailable` | `updateSlot` chặn slot | thông báo bệnh nhân |

## 4. Cấu hình

| Biến môi trường | Mặc định đề xuất | Ghi chú |
| --- | --- | --- |
| `WAITLIST_ENABLED` | `false` | Tắt: không chạy sweeper; API waitlist trả 404 |
| `OFFER_TTL_MINUTES` | 30 | **Cần xác nhận** Q5 |
| `OFFER_MIN_LEAD_MINUTES` | 120 | **Cần xác nhận** Q14 |
| `WAITLIST_MAX_OPEN_ENTRIES` | 3 | **Cần xác nhận** Q15 |
| `OFFER_SWEEP_INTERVAL_SECONDS` | 30 | Kỹ thuật |
