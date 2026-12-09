# PrioritizedBacklog.md — Bước 6: Prioritization (MoSCoW)

> Cột "AI đề xuất" là phân tích của AI dựa trên Business Value, mức cần thiết cho luồng chính, phụ thuộc, rủi ro, khả năng tận dụng API hiện có, độ phức tạp ước tính. Cột **"Human quyết định" để trống có chủ đích**: ưu tiên cuối cùng thuộc về nhóm/stakeholder.

| User Story | AI đề xuất | Human quyết định | Lý do (AI) |
| --- | --- | --- | --- |
| US-01 Đăng ký chờ | **Must** | □ | Là nguồn dữ liệu cho cả tính năng; không có thì không có gì để ghép. Tận dụng được `doctors`/`patients` hiện có; độ phức tạp thấp |
| US-06 Tự tìm và đề xuất khi hủy | **Must** | □ | Lõi giá trị: thay việc rà và gọi tay. Điểm chèn tự nhiên là luồng hủy lịch hiện có. Độ phức tạp cao (đồng thời, hết hạn) |
| US-03 Chấp nhận đề xuất | **Must** | □ | Hoàn tất vòng lặp; không có thì đề xuất vô nghĩa. Cần giao dịch nhiều bước (R-15) |
| US-04 Từ chối đề xuất | **Must** | □ | Phản hồi bắt buộc của luồng; không có thì bệnh nhân bị kẹt; chi phí thấp khi đã có US-03 |
| US-08 Nhân viên can thiệp | **Should** | □ | Rủi ro nếu thiếu: không xử lý được ca ngoại lệ. Có thể bắt đầu bằng thao tác gán tay đơn giản |
| US-05 Thông báo | **Should** | □ | Rất cần trải nghiệm, nhưng MVP có thể chỉ hiển thị trong ứng dụng; kênh SMS/email là phần phức tạp (R-03) |
| US-07 Nhân viên xem danh sách chờ/đề xuất | **Should** | □ | Giá trị theo dõi và minh bạch; tận dụng được các màn hình staff hiện có |
| US-09 Báo slot không có người nhận | **Could** | □ | Hữu ích nhưng nhân viên vẫn thấy slot trống trong danh sách slot hiện tại |
| US-02 Bệnh nhân xem/hủy mục chờ | **Should** | □ | Cần ở mức hủy mục chờ để tránh dữ liệu rác; phần xem vị trí liên quan riêng tư (Q16) nên **Could** |
| US-10 Thông báo bác sĩ | **Could** | □ | Liên quan BR-04 nhưng bác sĩ không đăng nhập và chưa có kênh; không chặn luồng chính |
| US-12 Báo cáo hiệu quả | **Could** | □ | Cần để chứng minh Success Criteria nhưng có thể truy vấn trực tiếp DB ở MVP |
| US-11 Cấu hình tham số | **Won't (đợt này)** | □ | Chưa có vai trò Admin; ở MVP đặt hằng số cấu hình trong mã/biến môi trường |

## MVP đề xuất (Must Have)
US-01, US-06, US-03, US-04.

## Điểm cần Human xem xét đặc biệt

1. **US-08** AI để Should, nhưng nếu nhóm coi quyền can thiệp của nhân viên là điều kiện để dám triển khai thì nên nâng lên Must (AI khó đánh giá mức chấp nhận rủi ro vận hành).
2. **US-05** AI để Should vì có thể làm trong ứng dụng; nếu bệnh nhân không đăng nhập thường xuyên mà không có thông báo ngoài ứng dụng thì tính năng gần như vô hiệu, cần cân nhắc nâng lên Must.
3. **US-10** AI để Could; nếu BR-04 là yêu cầu pháp lý/nội bộ cứng thì phải nâng lên.

## Câu hỏi thảo luận (để nhóm điền)

- AI và Human có chọn khác nhau không? Nguyên nhân: _______
- Quyết định nào phụ thuộc giá trị nghiệp vụ AI khó tự xác định? (gợi ý: mức chấp nhận rủi ro khi thiếu thông báo ngoài ứng dụng, tầm quan trọng của BR-04)
- Story nào AI đánh giá cao nhưng nhóm chưa nên làm? (gợi ý: US-06 phức tạp nhất, cân nhắc cắt bản đầu chỉ làm gán thủ công có gợi ý)

> Lưu ý: "Một quyết định Human điều chỉnh khác AI" cho slide phải do nhóm tự chọn ở cột "Human quyết định"; tôi không điền thay.
