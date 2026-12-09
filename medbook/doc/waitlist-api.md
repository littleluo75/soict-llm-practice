# MedBook - API Danh sách chờ (Waitlist)

Phạm vi: T01–T09 (US-01 đăng ký chờ, US-02 xem/rút, US-03 chấp nhận, US-04 từ chối, US-05 thông báo, US-06 tự ghép slot). Nguồn sự thật là mã nguồn trong `src/routes` và `src/services`. Theo quy ước chung ở [backend-flows.md](./backend-flows.md): tiền tố `/api`, thành công `{ "data": ... }`, lỗi `{ "error": "<tiếng Việt>" }`, header `X-Demo-User-Id`.

Bật bằng `WAITLIST_ENABLED=true`. Khi tắt, mọi endpoint trong tài liệu này trả `404 { "error": "Không tìm thấy API" }`.

## 1. Endpoint

| Method | Path | Vai trò | Request | Response `data` |
| --- | --- | --- | --- | --- |
| `POST` | `/api/waitlist` | patient | `{ doctorId, dateFrom, dateTo, type?, currentAppointmentId? }` | Mục chờ vừa tạo (201), kèm `offer` nếu được đề xuất ngay, ngược lại `null` |
| `GET` | `/api/my-waitlist` | patient | — | Các mục chờ của tôi (mới nhất trước) |
| `POST` | `/api/waitlist/:id/cancel` | patient (chủ) | `{}` | Mục chờ ở trạng thái `removed` |

`dateFrom`, `dateTo` có dạng `YYYY-MM-DD`. `type` là `in_person`, `online` hoặc bỏ trống (loại nào cũng được).

Ví dụ:

```bash
curl -X POST http://localhost:4300/api/waitlist \
  -H "Content-Type: application/json" -H "X-Demo-User-Id: 1" \
  -d '{"doctorId":1,"dateFrom":"2026-12-03","dateTo":"2026-12-09","currentAppointmentId":1}'
```

## 2. Quy tắc đã chốt

| ID | Quy tắc |
| --- | --- |
| A1 | **Trùng** = cùng bệnh nhân, cùng bác sĩ, và khoảng ngày **giao nhau** (kể cả chỉ chung 1 ngày) với một mục chờ đang mở (`waiting`/`offered`). Khoảng ngày rời nhau với cùng bác sĩ thì hợp lệ. Được cưỡng chế 2 lớp: service kiểm dưới khóa bệnh nhân, và exclusion constraint `no_overlapping_open_entries` |
| A2 | Chỉ từ chối khi **ngày kết thúc** trước hôm nay (theo `current_date` của DB). Ngày bắt đầu trong quá khứ vẫn được nhận |
| A4 | Khoảng chờ tối đa **7 ngày, tính cả hai đầu** (`WAITLIST_MAX_RANGE_DAYS`, mặc định 7) |
| A5 | Tối đa **3** mục chờ đang mở cho mỗi bệnh nhân (`WAITLIST_MAX_OPEN_ENTRIES`) |
| AC-01.2 | `currentAppointmentId` phải là lịch đang hoạt động (`booked`/`confirmed`) của chính bệnh nhân, với cùng bác sĩ. Lịch này giữ nguyên khi đăng ký |

## 3. Bảng mã lỗi (A3 — bổ sung vào API catalogue)

### `POST /api/waitlist`

| HTTP | Thông điệp | Khi nào |
| --- | --- | --- |
| 400 | `Thiếu doctorId` / `Thiếu dateFrom` / `Thiếu dateTo` | Thiếu trường bắt buộc |
| 400 | `doctorId không hợp lệ` | Không phải số nguyên dương |
| 400 | `Ngày phải có dạng YYYY-MM-DD và là ngày có thật` | Sai định dạng, hoặc ngày không tồn tại (vd. `2026-02-30`) |
| 400 | `Khoảng ngày không hợp lệ` | `dateTo` trước `dateFrom` |
| 400 | `Khoảng ngày chờ tối đa 7 ngày` | Vượt giới hạn A4 (con số theo cấu hình) |
| 400 | `Ngày kết thúc đã qua` | `dateTo` trước hôm nay (A2) |
| 400 | `Loại khám không hợp lệ (in_person hoặc online)` | `type` lạ |
| 400 | `currentAppointmentId không hợp lệ` | Không phải số nguyên dương |
| 400 | `Lịch hẹn hiện tại không thuộc bác sĩ đã chọn` | Lịch liên kết là của bác sĩ khác |
| 401 | `Thiếu tài khoản demo` (và các lỗi auth sẵn có) | Không có / sai `X-Demo-User-Id` |
| 403 | `Không đủ quyền` | Người gọi không phải patient |
| 403 | `Lịch hẹn hiện tại không thuộc về bạn` | Liên kết lịch của bệnh nhân khác |
| 404 | `Không tìm thấy bác sĩ` | `doctorId` không tồn tại |
| 404 | `Không tìm thấy lịch hẹn hiện tại` | `currentAppointmentId` không tồn tại |
| 409 | `Bạn đã có mục chờ với bác sĩ này trùng khoảng ngày đã chọn` | Trùng theo A1 |
| 409 | `Đã đạt số mục chờ tối đa (3)` | Vượt giới hạn A5 (con số theo cấu hình) |
| 409 | `Lịch hẹn hiện tại đã bị hủy, không thể dùng để đổi lịch` | Lịch liên kết không còn hoạt động |

### `GET /api/my-waitlist`

401 / 403 như trên.

### `POST /api/waitlist/:id/cancel`

| HTTP | Thông điệp | Khi nào |
| --- | --- | --- |
| 403 | `Không đủ quyền` | Mục chờ của người khác, hoặc người gọi không phải patient |
| 404 | `Không tìm thấy mục chờ` | Id không tồn tại hoặc không phải số |
| 409 | `Mục chờ đã kết thúc` | Mục chờ không còn `waiting`/`offered` |

Khi rút một mục đang `offered`, offer đang mở của mục đó chuyển sang `cancelled` trong cùng transaction. Slot đó được đề xuất cho người kế tiếp. Có thể trả 409 `Mục chờ vừa có đề xuất mới, vui lòng thử lại` khi một offer được tạo đúng lúc đang rút.

## 4. Đề xuất (offer) và thông báo

| Method | Path | Vai trò | Request | Response `data` |
| --- | --- | --- | --- | --- |
| `GET` | `/api/my-offers` | patient | — | Mọi offer của tôi (mới nhất trước): `id, entryId, slotId, patientId, status, expiresAt (ISO), createdAt, resolvedAt, reason, appointmentId, doctorId, doctorName, room, date, startTime, endTime` |
| `POST` | `/api/offers/:id/accept` | patient (chủ) | `{}` | Lịch hẹn mới (`booked`) |
| `POST` | `/api/offers/:id/decline` | patient (chủ) | `{}` | Offer `declined` |
| `GET` | `/api/notifications` | patient, staff | `?unread=true` | Thông báo của chính mình |
| `POST` | `/api/notifications/:id/read` | chủ thông báo | `{}` | Thông báo đã đọc |

### Mã lỗi

| HTTP | Thông điệp | Khi nào |
| --- | --- | --- |
| 403 | `Không đủ quyền` | Offer / thông báo của người khác, hoặc staff gọi API offer |
| 404 | `Không tìm thấy đề xuất` / `Không tìm thấy thông báo` | Id không tồn tại hoặc không phải số nguyên |
| 409 | `Đề xuất đã hết hạn` | Quá `expiresAt` (so theo giờ database). Offer chuyển `expired`, slot chuyển người kế tiếp |
| 409 | `Khung giờ không còn khả dụng` | Slot đã bị đặt hoặc bị chặn. Offer chuyển `unavailable` |
| 409 | `Đề xuất đã được xử lý` | Offer đã `accepted` / `declined` / `cancelled` |
| 409 | `Trùng giờ với lịch khác của bạn` | BR-02. Offer vẫn mở |

## 5. Thay đổi hành vi của API đã có (chỉ khi bật cờ)

| API | Thay đổi |
| --- | --- |
| `POST /api/appointments` | 409 `Khung giờ đang được giữ cho bệnh nhân trong danh sách chờ` |
| `POST /api/appointments/:id/cancel` | Bỏ liên kết mục chờ với lịch bị hủy; ghép slot vừa trống; không có ai thì báo nhân viên |
| `POST /api/slots` | Ghép slot mới |
| `PUT /api/slots/:id` | Mở lại → ghép. Chặn → offer mở thành `unavailable`. Đổi giờ khi có offer → 409 `Không thể đổi giờ khung giờ đang được đề xuất cho người chờ` |
| `GET /api/slots/available`, `GET /api/doctors/:id/slots`, `GET /api/doctors` | Không hiện / không đếm slot đang giữ |

Áp dụng cả khi tắt cờ: id không phải số nguyên (`"1abc"`, `1.5`, vượt int32) bị từ chối; lỗi 500 chỉ trả `Lỗi máy chủ`.

## 6. Quy tắc ghép

Ứng viên: mục `waiting`, cùng bác sĩ, ngày slot trong khoảng chờ; không có offer mở khác; không trùng giờ với lịch đang hoạt động (trừ lịch đang muốn đổi); chưa từ chối / bỏ lỡ chính slot đó; không phải người vừa tự hủy slot đó. Thứ tự theo thời điểm đăng ký. Slot phải còn hơn `OFFER_MIN_LEAD_MINUTES` phút. Từ chối thì giữ vị trí; hết hạn `WAITLIST_MAX_MISSES` lần liên tiếp thì bị gỡ.

## 7. Biến môi trường

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `WAITLIST_ENABLED` | `false` | Bật API waitlist (`docker-compose.yml` bật cho demo) |
| `WAITLIST_MAX_OPEN_ENTRIES` | `3` | A5 |
| `WAITLIST_MAX_RANGE_DAYS` | `7` | A4 |
| `OFFER_TTL_MINUTES` | `15` | Hạn phản hồi (không vượt quá giờ bắt đầu slot) |
| `OFFER_MIN_LEAD_MINUTES` | `120` | Slot sát giờ hơn ngưỡng này không được đề xuất |
| `WAITLIST_MAX_MISSES` | `2` | Số lần hết hạn liên tiếp trước khi gỡ khỏi danh sách |
| `OFFER_SWEEP_INTERVAL_SECONDS` | `30` | Chu kỳ quét offer quá hạn |
| `HOSPITAL_TZ` | `Asia/Ho_Chi_Minh` | Múi giờ của `date` + `start_time` |
