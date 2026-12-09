# ArchitectureDecision.md — Bước 2 & 3: Phương án, đánh giá, quyết định

> Ba phương án đều chỉ **thêm** bảng/API, giữ nguyên hợp đồng API cũ, không thêm Business Rule. Điểm số là của AI; trọng số và quyết định cuối thuộc Software Architect.

## 1. Architecture Alternatives

| | **Option A — Đồng bộ, hết hạn "lười"** | **Option B — Mô-đun Waitlist trong monolith + sweeper** | **Option C — Dịch vụ Waitlist riêng + broker** |
| --- | --- | --- | --- |
| Ý tưởng chính | Logic ghép gọi trực tiếp trong các service hiện có. Offer hết hạn chỉ được phát hiện khi có request chạm vào (xem offer, chấp nhận, hủy, xem danh sách slot) | Mô-đun `waitlistService` + `offerService` theo phân tầng hiện tại. Các điểm kích hoạt gọi mô-đun trong cùng transaction. Một sweeper chạy định kỳ trong cùng tiến trình xử lý offer quá hạn | Dịch vụ riêng, DB riêng. MedBook phát sự kiện slot qua broker; dịch vụ waitlist phản hồi offer |
| Reuse | Toàn bộ service/repository, auth, pool | Như A | Chỉ auth và dữ liệu qua API |
| Extend / New | Extend 4 điểm kích hoạt + 3 truy vấn đọc; New: 3 bảng | Như A, cộng sweeper (một hàm + `setInterval` trong `start()`) | Dịch vụ, broker, DB, contract sự kiện, deploy |
| Integration | Gọi hàm | Gọi hàm; sweeper đọc DB | Sự kiện bất đồng bộ, nhất quán cuối cùng |
| Requirement | US-01, 03, 04, 06; AC-06.5 **chỉ một phần**: offer quá hạn không tự chuyển cho người kế tiếp nếu không ai thao tác | Đủ US-01, 03, 04, 06 và AC-06.1–06.8, AC-03.1–03.8 | Như B |
| Trade-off | Ít thành phần nhất; slot có thể bị giữ quá hạn tới khi có request | Thêm một tác vụ nền; vẫn một DB, một transaction cho BR-03 | Khó giữ BR-03 nguyên tử khi slot và offer ở hai DB; trái PRD (không tích hợp ngoài, Compose chỉ app + DB) |
| Risk / Assumption | Chấp nhận được nếu stakeholder đồng ý hết hạn "lười" (Q5) | Phải bảo đảm sweeper không chạy trong test và không chạy trùng | Chi phí vận hành; đội ngũ nhỏ |

## 2. Tiêu chí và lý do

- **Giữ:** đáp ứng requirement, nhất quán dữ liệu (BR-03 là rule quan trọng nhất theo ADR-004), phù hợp kiến trúc (ADR-006, PRD §8 "không tích hợp service ngoài"), độ đơn giản, rollback, thời gian.
- **Hạ trọng số:** khả năng mở rộng, vì quy mô là một bệnh viện demo (6 bác sĩ, 12 slot seed).
- **Bỏ:** chi phí hạ tầng riêng, vì A và B không thêm hạ tầng.

## 3. Trade-off Matrix (điểm 1–5)

| Tiêu chí | Trọng số | A | B | C |
| --- | --- | --- | --- | --- |
| Đáp ứng Requirement/AC | 20 | 3 | 5 | 5 |
| Nhất quán dữ liệu / độ tin cậy | 20 | 4 | 5 | 2 |
| Phù hợp kiến trúc hiện tại và PRD | 15 | 5 | 4 | 1 |
| Độ đơn giản triển khai | 15 | 5 | 4 | 1 |
| Khả năng rollback | 10 | 5 | 4 | 2 |
| Khả năng bảo trì | 10 | 3 | 4 | 3 |
| Thời gian triển khai | 5 | 5 | 4 | 1 |
| Khả năng mở rộng | 5 | 2 | 3 | 5 |
| **Tổng** (tối đa 500) | 100 | **405** | **435** | **250** |

**Độ nhạy:** B thắng A chủ yếu nhờ tiêu chí "Đáp ứng Requirement", mà điểm này phụ thuộc AC-06.5 và Q5 **chưa được xác nhận**. Nếu stakeholder chấp nhận hết hạn "lười", điểm A ở tiêu chí đó lên 5 và A thắng (445 so với 435). Con số chỉ hỗ trợ thảo luận, không thay quyết định.

## 4. Phản biện độc lập

- **Giả định chưa chắc:** "slot phải được chuyển tự động khi hết hạn" — chính là AC-06.5, nhưng thời hạn (Q5) còn mở. Nếu thời hạn ngắn và lưu lượng thấp, A có thể để slot bị giữ lâu hơn thời hạn nhiều.
- **Rủi ro bỏ sót nếu chọn B:** sweeper khởi động khi nạp module làm treo test; nhiều bản app chạy song song; sweeper ngừng mà không ai biết.
- **Khi nào A hợp hơn:** demo ngắn, ưu tiên ít mã, chấp nhận nhân viên tự xử lý offer quá hạn.
- **Khi nào C hợp hơn:** bệnh viện cần nhiều kênh thông báo ngoài hoặc nhiều hệ thống cùng nghe sự kiện lịch hẹn. Không khớp PRD hiện tại.
- **Câu hỏi cho Architect:** Chặn đặt trực tiếp slot đang giữ (Q8)? Thời hạn offer (Q5)? Chấp nhận service gọi service (lệch ADR-006)?

## 5. Architecture Decision

| Nội dung | Quyết định |
| --- | --- |
| Phương án AI đề xuất cao nhất | **Option B** (435/500), kèm cảnh báo độ nhạy ở mục 3 |
| Phương án nhóm lựa chọn | □ *(Human điền)* — AI khuyến nghị B |
| Lý do (AI) | Đáp ứng trọn AC-06.5/AC-03.4; một DB, một transaction cho BR-03; bám ADR-003/004/006; không thêm hạ tầng ngoài PostgreSQL |
| Trade-off chấp nhận | Một tác vụ nền trong tiến trình; thông báo chỉ trong ứng dụng; một ngoại lệ service-gọi-service |
| Rủi ro còn lại | K-05, K-06, K-07; Q3, Q5, Q8 chưa chốt |

### Các quyết định con (chi tiết ở `ADR-drafts.md`)

| ID | Quyết định | Rule / AC |
| --- | --- | --- |
| D1 | Giữ slot bằng offer mở; **không** thêm giá trị vào `slots.status` | ADR-003, AC-06.1, AC-06.6 |
| D2 | Một offer mở mỗi slot và mỗi bệnh nhân, bảo đảm bằng partial unique index; insert dùng `ON CONFLICT DO NOTHING` | PR-01, AC-06.7 |
| D3 | Thứ tự khóa: appointment (id tăng dần) → slot (id tăng dần) → offer → mục chờ | ADR-004, AC-03.1 |
| D4 | Bốn điểm kích hoạt ghép gọi chung `offerService.matchSlot(client, slotId)` hoặc `matchEntry(client, entryId)` | AC-06.1, I-12, I-14 |
| D5 | Sweeper khởi động trong `start()`, bật bằng `WAITLIST_ENABLED`; logic tách thành `runSweepOnce()` để test gọi trực tiếp | AC-06.5 |
| D6 | Thông báo MVP chỉ là bảng trong ứng dụng; không outbox, không retry | PRD §3, US-05 |
| D7 | Không có bảng nhật ký riêng; dấu vết nằm ở cột trạng thái, thời điểm, người thực hiện, lý do trên offer và mục chờ | PRD §3 (loại audit log pháp lý) |
