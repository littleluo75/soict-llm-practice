# StateTransition.md — Bước 4: State View

## 1. Offer (`slot_offers.status`)

```mermaid
stateDiagram-v2
  [*] --> offered: matchSlot / matchEntry
  offered --> accepted: bệnh nhân chấp nhận (trước hạn, slot còn, không trùng giờ)
  offered --> declined: bệnh nhân từ chối
  offered --> expired: quá hạn (sweeper hoặc accept muộn)
  offered --> unavailable: nhân viên chặn slot
  offered --> cancelled: nhân viên hủy (Sau MVP)
```

| Từ | Sang | Ai | Tác dụng kèm theo | AC |
| --- | --- | --- | --- | --- |
| — | `offered` | hệ thống | mục chờ → `offered`; thông báo | AC-06.1 |
| `offered` | `accepted` | patient | lịch mới; lịch cũ hủy; mục chờ → `fulfilled`; `matchSlot(slot cũ)` | AC-03.1, 03.2 |
| `offered` | `declined` | patient | mục chờ → `waiting`; `matchSlot(S)` | AC-03.3 |
| `offered` | `expired` | hệ thống | `miss_count + 1`; mục chờ → `waiting` hoặc `removed` (Q6); `matchSlot(S)`; thông báo | AC-06.5, 03.4 |
| `offered` | `unavailable` | hệ thống khi slot bị chặn | mục chờ → `waiting`; thông báo | AC-03.5 |
| `offered` | `cancelled` | staff | mục chờ → `waiting`; `matchSlot(S)` | US-08 |

Năm trạng thái ngoài `offered` là trạng thái cuối. Chuyển không hợp lệ trả 409.

## 2. Mục chờ (`waitlist_entries.status`)

| Từ | Sang | Điều kiện |
| --- | --- | --- |
| — | `waiting` | Đăng ký hợp lệ (AC-01.1) |
| `waiting` | `offered` | Có offer mới |
| `offered` | `waiting` | Offer `declined` / `expired` / `unavailable` / `cancelled` |
| `offered` | `fulfilled` | Offer `accepted` |
| `waiting`, `offered` | `removed` | Bệnh nhân hoặc nhân viên rút; hoặc hết hạn liên tiếp quá ngưỡng (Q6). Nếu đang `offered` thì offer chuyển `cancelled` |
| `waiting` | `expired` | `date_to` đã qua (sweeper; Q15) |

## 3. Ảnh hưởng tới trạng thái hiện có (không thêm giá trị mới)

| Sự kiện | Appointment | Slot |
| --- | --- | --- |
| Offer mở | — | vẫn `available`, bị ẩn khỏi danh sách trống và bị chặn đặt trực tiếp |
| Chấp nhận | mới: `booked`; cũ: `booked`/`confirmed` → `cancelled` | S: `available` → `booked`; S0: `booked` → `available` |
| Lịch mới cần xác nhận? | Lịch mới ở `booked`, nhân viên xác nhận như thường lệ (BR-10; **Cần xác nhận** nếu lịch cũ đã `confirmed`) | — |
