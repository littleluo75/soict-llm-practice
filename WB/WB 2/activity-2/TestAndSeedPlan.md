# TestAndSeedPlan.md — Kế hoạch kiểm thử và dữ liệu demo

Theo quy ước repo: `node --test --test-concurrency=1`, DB thật, `migrateAndSeed({ reset: true })` trước mỗi test. **Không** thêm test vào `tests/regression-core.test.js` (file này tự ghi cấm); test mới đặt ở `tests/waitlist.test.js`.

## 1. Regression
`npm test` với `WAITLIST_ENABLED` bật và tắt: toàn bộ `regression-core.test.js` phải pass. Đặc biệt các ca: đặt slot, đặt đồng thời, hủy, mở lại slot, thông điệp "Khung giờ đã được đặt".

## 2. Test mới (gắn AC)

| Test | AC |
| --- | --- |
| Bệnh nhân đăng ký chờ hợp lệ | AC-01.1 |
| Đăng ký trùng → 409; khoảng ngày sai → 400; nhân viên gọi API bệnh nhân → 403 | AC-01.3, 01.4, 01.6 |
| Hủy lịch khi có người chờ → offer cho người đăng ký sớm nhất; người sau không có offer | AC-06.1 |
| Người đứng đầu có lịch trùng giờ → bị bỏ qua | AC-06.2 |
| Không có người chờ → không offer; slot vẫn đặt được | AC-06.3 |
| Slot đang có offer không xuất hiện ở `GET /slots/available` và `GET /doctors/:id/slots` | ADR-008 |
| Đặt trực tiếp slot đang giữ → 409 | AC-06.6 |
| Từ chối → offer chuyển người kế tiếp | AC-06.4, AC-03.3 |
| Đặt `expires_at` về quá khứ bằng SQL, gọi `runSweepOnce()` → `expired` và chuyển người kế tiếp | AC-06.5 |
| Đặt `expires_at` về quá khứ, gọi `accept` → 409, không tạo lịch | AC-03.4 |
| Chấp nhận → lịch mới `booked`, lịch cũ `cancelled`, slot cũ `available` (và được ghép tiếp nếu có người chờ) | AC-03.1 |
| Nhân viên chặn slot đang giữ → offer `unavailable`; `accept` → 409 | AC-03.5 |
| Bệnh nhân khác chấp nhận offer không phải của mình → 403 | AC-03.6 |
| Hai `accept` đồng thời (`Promise.all`) → một 200, một 409 | AC-03.8 |
| `accept` song song với hủy lịch cũ → không deadlock, dữ liệu nhất quán | D3 |
| Hai slot trống cùng lúc, cùng ứng viên đầu → ứng viên chỉ có một offer | AC-06.7 |
| Tạo slot mới khi có người chờ → offer | I-12 |
| Đăng ký chờ khi đã có slot trống phù hợp → offer ngay | I-14 |

## 3. Dữ liệu demo (seed bổ sung, đề xuất)

Dựa trên seed hiện có: bác sĩ 1 có slot 1 (hôm nay 08:00, trống), slot 2 (hôm nay 08:30, lịch #1 của An), slot 3 (ngày mai, trống).

Kịch bản 5 phút:
1. Huy (`huy@medbook.local`) và Nhi đăng ký chờ bác sĩ 1 cho hôm nay. Huy được offer ngay cho slot 1 (vì slot 1 đang trống) → minh họa I-14. Huy từ chối → offer chuyển cho Nhi.
2. An hủy lịch #1 → slot 2 trống → hệ thống tạo offer cho người chờ kế tiếp phù hợp.
3. Người nhận chấp nhận → lịch mới xuất hiện trong "Lịch của tôi"; nhân viên thấy lịch `booked` để xác nhận.

**Lưu ý giờ:** slot 1 và slot 2 nằm lúc 08:00–09:00 hôm nay. Demo vào ban ngày thì hai slot này đã qua hoặc nằm dưới ngưỡng `OFFER_MIN_LEAD_MINUTES`, nên sẽ không có offer nào được tạo. Đặt `OFFER_MIN_LEAD_MINUTES=0` không đủ vì slot đã qua giờ vẫn bị loại. Nên thêm vào seed hai slot ngày mai cho bác sĩ 1 (một trống, một có lịch của An) và chạy kịch bản trên các slot đó, với khoảng chờ là ngày mai.

Seed không nên chèn sẵn offer, vì `expires_at` phụ thuộc thời điểm khởi động; tạo mục chờ qua API trong lúc demo là đủ.
