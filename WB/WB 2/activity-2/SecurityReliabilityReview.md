# SecurityReliabilityReview.md — Bước 5.1: Top Risk Review

AI phát hiện và đề xuất; Human xác nhận mức rủi ro và chọn biện pháp. Không đổi Business Rule.

## A. Ba tình huống bắt buộc

| Tình huống | Tác động | Mitigation đề xuất | Human cần quyết định? |
| --- | --- | --- | --- |
| **S1. Hai bệnh nhân chấp nhận cùng một slot gần như đồng thời** | Hai lịch trên một slot (vi phạm BR-03) | (1) Index `one_open_offer_per_slot` nên chỉ một bệnh nhân có offer cho slot. (2) Nếu một người chấp nhận offer trong khi người khác đặt trực tiếp: cả hai khóa slot `FOR UPDATE`; `bookAppointment` thấy offer mở → 409; nếu offer đã `accepted` thì slot `booked` → 409. (3) Index `one_active_appointment_per_slot` là lưới cuối; `23505` trả 409 thay vì 500. (4) Test đồng thời theo mẫu `Promise.all` đã có | Có: Q8 (chặn đặt trực tiếp khi slot đang giữ) |
| **S2. Thông báo không đến được bệnh nhân nhưng offer vẫn đang đếm giờ** | Bệnh nhân không biết có offer, offer hết hạn oan | Ở MVP thông báo chỉ là bảng trong ứng dụng, ghi cùng transaction với offer, nên không có "gửi thất bại". Rủi ro thật là **bệnh nhân không mở ứng dụng**. Biện pháp: thời hạn đủ dài; hết hạn không phạt ngay (Q6); số thông báo chưa đọc hiển thị ngay khi đăng nhập. Nếu sau này có SMS/email: thêm outbox, retry, và cân nhắc tính giờ từ lúc gửi thành công | **Có**: thời hạn (Q5), có phạt khi hết hạn không (Q6), có cần kênh ngoài không (Q10) |
| **S3. Bệnh nhân chấp nhận offer đã hết hạn** | Lấy slot đã được chuyển cho người khác | `accept` luôn so `expires_at` với `now()` của DB, không dựa vào trạng thái mà sweeper đã cập nhật. Quá hạn: đánh dấu `expired`, chuyển người kế tiếp, **commit**, rồi trả 409 "Đề xuất đã hết hạn" | Có: có thời gian ân hạn không (Q5) |

## B. Rủi ro khác

| ID | Góc nhìn | Rủi ro | Thành phần | Mức | Mitigation | Human? |
| --- | --- | --- | --- | --- | --- | --- |
| SR-01 | Security | Giả mạo `X-Demo-User-Id` để chấp nhận offer hoặc đọc danh sách chờ của người khác | mọi route mới | High (đã biết, ADR-002) | Kiểm sở hữu ở service (`offer.patient_id = req.user.patientId`). Ghi rõ: không dùng dữ liệu thật khi chưa có auth thật | **Có** |
| SR-02 | Privacy | Lộ thông tin bệnh nhân khác qua danh sách chờ, offer, thông báo | `waitlist`, `offers`, `notifications`, `GET /patients` | High | Bệnh nhân chỉ thấy dữ liệu của mình; không lộ vị trí hàng chờ; thông báo không chứa dữ liệu y tế; `GET /patients` chỉ trả id + tên, chỉ cho staff | Có (Q16) |
| SR-03 | Security / Fairness | Nhân viên hủy offer hoặc đăng ký hộ để vượt hàng | API staff (Sau MVP) | Medium | Bắt buộc `reason`; lưu `resolved_by`, `created_by` | Có (Q11) |
| SR-04 | Security | Đăng ký chờ hàng loạt | `POST /waitlist` | Low | Giới hạn số mục chờ; index chống trùng | Có (Q15) |
| SR-05 | Concurrency | Deadlock giữa hủy lịch, chấp nhận, đặt, quản lý slot | services | Medium | Thứ tự khóa D3 ở mọi luồng; nếu gặp `40P01` trả 409 "Vui lòng thử lại" | Không |
| SR-06 | Concurrency | `ON CONFLICT` làm bỏ qua ứng viên hợp lệ khi tranh chấp | `matchSlot` | Low | Thử ứng viên kế tiếp trong vòng lặp có giới hạn | Không |
| SR-07 | Consistency | `updateSlot` hiện không có transaction nên race với offer và đặt lịch | `slotService` | Medium | Bọc transaction, khóa slot trước khi kiểm | Có (sửa luồng cũ) |
| SR-08 | Consistency | Đổi giờ slot khi offer đang mở làm offer sai giờ | `updateSlot` | Medium | Từ chối 409 khi có offer mở | Có |
| SR-09 | Failure | App khởi động lại khi offer đang mở | offer, sweeper | Low | Offer nằm trong DB; sweeper xử lý ở lần chạy kế tiếp | Không |
| SR-10 | Failure | Sweeper ngừng mà không ai biết | `offerSweeper` | Medium | Bắt lỗi trong mỗi vòng, log lỗi; `accept` vẫn đúng nhờ kiểm thời gian trực tiếp; slot bị giữ quá hạn là hậu quả tối đa | Có: có cần giám sát không (PRD loại observability phức tạp) |
| SR-11 | Failure | Sweeper chạy khi test hoặc khi nạp module làm treo `node --test` | `server.js` | Medium | Chỉ khởi động trong `start()`; test gọi `runSweepOnce()` trực tiếp | Không |
| SR-12 | Failure | Chuỗi dây chuyền dài khi chấp nhận giải phóng slot cũ | `accept` → `matchSlot` | Low | Mỗi lần chỉ tạo tối đa một offer cho slot cũ; không đệ quy | Không |
| SR-13 | Business | FIFO thiên vị người thao tác nhanh; quy tắc hết hạn chưa rõ | hàm chọn | Medium | Chốt Q1, Q6; công khai quy tắc | **Có** |
| SR-14 | Business | Múi giờ: so sánh ngày/giờ slot với `now()` | hàm chọn, sweeper | Medium | Một hàm duy nhất ghép `date + start_time` theo múi giờ bệnh viện | Có (K-07) |
| SR-15 | Reliability | Tắt tính năng khi đang có offer mở | triển khai | Medium | Khi `WAITLIST_ENABLED=false`: sweeper dừng; một script đổi mọi offer mở thành `cancelled` để slot hiện lại | Có |
