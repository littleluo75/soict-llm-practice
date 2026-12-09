# DesignContext.md — Tổng hợp đầu ra Activity 2

Bản này thay thế bản trước sau khi rà lại repo. Thay đổi chính: thêm 3 điểm kích hoạt ghép (tạo slot, mở lại slot, đăng ký chờ), ẩn slot đang giữ khỏi danh sách trống, xử lý lỗi `23505`, thêm `GET /patients` cho nhân viên, gắn nhãn MVP/Sau, bỏ outbox và bảng nhật ký cho đúng phạm vi PRD, thêm ADR và kế hoạch test.

## 1. Architecture Blueprint

| File | Nội dung |
| --- | --- |
| `ImpactAnalysis.md` | Task-specific Context, sự thật trong code, 21 mục tác động |
| `ArchitectureDecision.md` | 3 phương án, trade-off matrix kèm độ nhạy, phản biện, quyết định D1–D7 |
| `ComponentDesign.md` | Structural View, nhãn MVP/Sau |
| `InteractionFlow.md` | Điểm kích hoạt, luồng chính, 12 luồng ngoại lệ |
| `ApiEventCatalogue.md` | API mới (MVP/Sau), API cũ đổi hành vi, event nội bộ, cấu hình |
| `DataModel.md` | 3 bảng mới, SQL, truy vấn chọn ứng viên, ràng buộc nhất quán |
| `StateTransition.md` | Vòng đời offer và mục chờ |
| `SecurityReliabilityReview.md` | 3 tình huống bắt buộc, 15 rủi ro |
| `RequirementTraceabilityReview.md` | Ma trận truy vết US/AC/BR |
| `ADR-drafts.md` | ADR-008…010 và tài liệu repo cần cập nhật |
| `TestAndSeedPlan.md` | Test theo AC, kịch bản demo |

## 2. Tóm tắt kiến trúc

- **Option B** (AI khuyến nghị, chờ Human phê duyệt): mô-đun `waitlistService` + `offerService` trong monolith; sweeper trong tiến trình; thông báo trong ứng dụng.
- **3 bảng mới:** `waitlist_entries`, `slot_offers`, `notifications`. Bảng cũ không đổi.
- **Giữ slot** bằng offer mở; ẩn khỏi danh sách trống; chặn đặt trực tiếp.
- **Thứ tự khóa:** appointment → slot (id tăng dần) → offer → mục chờ.
- **Rollback:** `WAITLIST_ENABLED=false`.

## 3. Đã đủ ngữ cảnh cho AI Developer chưa?

**Đủ để bắt đầu MVP:** file cần sửa, bảng và SQL, API kèm thông điệp lỗi, trạng thái, thứ tự khóa, truy vấn chọn ứng viên, test gắn AC, quy ước repo (không ORM, phân tầng, tiếng Việt, test ở file riêng).

**Cần Human chốt trước khi giao (ảnh hưởng mã):**

| # | Câu hỏi | Mặc định đang dùng |
| --- | --- | --- |
| 1 | Q8: chặn đặt trực tiếp slot đang giữ? | Có chặn |
| 2 | Q5: thời hạn offer, ân hạn? | 30 phút, không ân hạn |
| 3 | Q3: chấp nhận offer có tự hủy lịch cũ? | Có |
| 4 | I-14: đăng ký chờ khi đã có slot trống → offer ngay hay từ chối? | Offer ngay |
| 5 | Q6: hết hạn có bị phạt? | Hết hạn 2 lần liên tiếp thì gỡ |
| 6 | Q1/Q2: thứ tự và điều kiện ghép | FIFO, cùng bác sĩ, khoảng ngày |
| 7 | R-02: BR-05/06 cho phép bệnh nhân tự đổi lịch qua offer? | Cho phép |
| 8 | K-07: múi giờ bệnh viện | Chưa chọn |

**Còn thiếu nhưng không chặn MVP:** thiết kế màn hình chi tiết, NFR có số đo, US-09/US-10.
