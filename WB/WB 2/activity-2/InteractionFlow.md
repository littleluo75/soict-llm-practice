# InteractionFlow.md — Bước 4: Interaction View

**Critical flow:** *Khi một slot trở nên khả dụng, hệ thống chọn bệnh nhân phù hợp, gửi offer và xử lý phản hồi.*
Thứ tự khóa (D3, theo ADR-004): appointment (id tăng dần) → slot (id tăng dần) → offer → mục chờ. "Event" ở đây là lời gọi hàm trong cùng transaction, không dùng broker.

## 1. Bốn điểm kích hoạt

| Điểm | Gọi | AC / mục tác động |
| --- | --- | --- |
| Hủy lịch (`POST /appointments/:id/cancel`) | `matchSlot(slotId)` | AC-06.1 |
| Mở lại slot (`PUT /slots/:id` với `status: available`) | `matchSlot(slotId)` | Q18, I-13 |
| Tạo slot (`POST /slots`) | `matchSlot(slotId)` | Q13, I-12 |
| Đăng ký chờ (`POST /waitlist`) | `matchEntry(entryId)` | I-14 |
| Offer kết thúc mà slot vẫn trống (từ chối, hết hạn, nhân viên hủy) | `matchSlot(slotId)` | AC-06.4, AC-06.5 |
| Chấp nhận offer giải phóng slot cũ | `matchSlot(oldSlotId)` | AC-03.1 |

## 2. Main Flow

| Step | Actor/Comp. | Action | API/Event | State |
| --- | --- | --- | --- | --- |
| 1 | Bình hoặc nhân viên | Hủy lịch L ở slot S | `POST /api/appointments/:id/cancel` (hiện có) | — |
| 2 | `appointmentService` | `BEGIN`; khóa L; kiểm quyền (BR-09); L `cancelled`; S `available` | nội bộ | appointment `cancelled`; slot `available` |
| 3 | `offerService.matchSlot` | Bỏ qua nếu S đã qua hoặc dưới ngưỡng (Q14). Lấy ứng viên đầu tiên đủ điều kiện, khóa `FOR UPDATE SKIP LOCKED` | `SlotAvailable` | — |
| 4 | `offerService` | `INSERT` offer cho Chi, `expires_at = now() + TTL` (Q5), `ON CONFLICT DO NOTHING`. Không chèn được → thử ứng viên kế tiếp | `OfferCreated` | offer `offered`; mục chờ `offered` |
| 5 | `offerService` | Ghi thông báo trong ứng dụng cho Chi | — | notification mới |
| 6 | `appointmentService` | `COMMIT`; đọc lại và trả response như cũ | 200 | — |
| 7 | Chi | Mở thẻ "Đề xuất cho tôi" | `GET /api/my-offers` | — |
| 8 | Chi | Chấp nhận | `POST /api/offers/:id/accept` | — |
| 9 | `offerService.accept` | `BEGIN`. Đọc offer (không khóa) để biết lịch cũ L0 và slot cũ S0. Khóa L0 → khóa S và S0 theo id tăng dần → khóa offer → khóa mục chờ | nội bộ | — |
| 10 | `offerService.accept` | Kiểm: offer thuộc Chi, đang `offered`, `expires_at > now()`, S `available`, không trùng giờ lịch hoạt động khác (trừ L0) | nội bộ | — |
| 11 | `offerService.accept` | S `booked`; tạo appointment mới `booked`; L0 `cancelled`, S0 `available` (Q3); offer `accepted`; mục chờ `fulfilled` | `OfferAccepted` | các trạng thái đổi trong một transaction |
| 12 | `offerService` | `matchSlot(S0)`; ghi thông báo xác nhận | `SlotAvailable` | — |
| 13 | `offerService` | `COMMIT`; trả lịch mới | 200 | — |

## 3. Alternative / Exception Flows

| Flow | Điều kiện | Xử lý | Kết quả | AC |
| --- | --- | --- | --- | --- |
| E1 Từ chối | `POST /offers/:id/decline` | Khóa offer; `declined`; mục chờ về `waiting` (vị trí theo Q6); `matchSlot(S)` | Lịch cũ giữ nguyên | AC-03.3, AC-06.4 |
| E2 Hết hạn | Sweeper thấy `expires_at <= now()` | `SKIP LOCKED`; `expired`; mục chờ về `waiting` hoặc `removed` theo Q6; `matchSlot(S)` | Chuyển người kế tiếp | AC-06.5 |
| E3 Chấp nhận muộn | Bấm sau hạn, sweeper chưa chạy | `accept` thấy quá hạn → `expired`, `matchSlot(S)`, `COMMIT`, trả 409 "Đề xuất đã hết hạn" | Không tạo lịch | AC-03.4 |
| E4 Slot không còn | Nhân viên đã chặn S | Ở `updateSlot`, offer đã chuyển `unavailable`; `accept` trả 409 | Lịch cũ giữ nguyên | AC-03.5 |
| E5 Không có ứng viên | Hàm chọn trả rỗng | Không tạo offer; slot `available` như cũ | Đặt trực tiếp được | AC-06.3 |
| E6 Đặt trực tiếp lúc có offer | `POST /appointments` cho S | Khóa S, thấy offer mở → 409 | Không có hai lịch | AC-06.6 (Q8) |
| E7 Bấm hai lần | Hai request cùng offer | Request sau chờ khóa, thấy `accepted` → 409 | Một lịch | AC-03.8 |
| E8 Lỗi giữa chừng | Bước 11–12 lỗi | `ROLLBACK` | Không lịch nửa vời | AC-03.7 |
| E9 Đăng ký chờ khi đã có slot trống | `POST /waitlist` | `matchEntry` tạo offer ngay cho slot sớm nhất phù hợp | Bệnh nhân nhận offer ngay | I-14 (**Cần xác nhận**) |
| E10 Hai slot trống cùng lúc, cùng ứng viên đầu | Hai transaction | Index một offer mở mỗi bệnh nhân + `ON CONFLICT DO NOTHING` → transaction sau chọn người kế tiếp | Mỗi bệnh nhân một offer | AC-06.7 |
| E11 Hủy lịch gốc khi đang có offer | Chi hủy L0 | Mục chờ giữ nguyên, bỏ liên kết L0; offer vẫn hiệu lực (**Cần xác nhận**) | — | R-13 |
| E12 Nhân viên hủy offer | `POST /offers/:id/cancel` (Sau) | `cancelled`; `matchSlot(S)` | — | US-08 |

## 4. Sequence (luồng chính)

```mermaid
sequenceDiagram
  participant B as Bình
  participant AS as appointmentService
  participant OS as offerService
  participant DB as PostgreSQL
  participant C as Chi
  B->>AS: POST /appointments/:id/cancel
  AS->>DB: BEGIN; khóa lịch; cancelled; slot available
  AS->>OS: matchSlot(S) cùng transaction
  OS->>DB: chọn ứng viên SKIP LOCKED; insert offer ON CONFLICT DO NOTHING; notification
  AS->>DB: COMMIT
  C->>OS: POST /offers/:id/accept
  OS->>DB: BEGIN; khóa L0 → S,S0 (id tăng dần) → offer → mục chờ
  OS->>DB: kiểm hạn, slot, trùng giờ
  OS->>DB: lịch mới booked; L0 cancelled; S0 available; offer accepted
  OS->>OS: matchSlot(S0)
  OS->>DB: COMMIT
```
