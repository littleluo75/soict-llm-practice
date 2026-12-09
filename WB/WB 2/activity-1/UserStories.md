# UserStories.md — Bước 3: User Story Backlog

> Dựa trên BusinessProblem.md và BusinessRules.md. Các story phụ thuộc câu hỏi còn **Open** được ghi ở cột cuối. Không có business rule mới nào được quyết ở đây. Hệ thống chỉ có 2 vai trò đăng nhập (BR-12), nên Doctor và System Administrator được ghi là actor nhận thông báo / cấu hình, **[Cần xác nhận]**.

## Patient

| ID | Actor | User Story | Business Value | Assumption / Open Question |
| --- | --- | --- | --- | --- |
| US-01 | Patient | Là bệnh nhân, tôi muốn đăng ký vào danh sách chờ cho một bác sĩ và khoảng ngày mong muốn, để được khám sớm hơn khi có slot trống. | Bệnh nhân không phải gọi hỏi liên tục; tạo nguồn dữ liệu cho việc ghép slot | Q2, Q3, Q15 |
| US-02 | Patient | Là bệnh nhân, tôi muốn xem và hủy các mục mình đang chờ cùng vị trí/trạng thái của chúng, để biết tình hình và rút lui khi không cần nữa. | Minh bạch, giảm cuộc gọi hỏi, giữ danh sách sạch | Q15, Q16 (hiển thị vị trí) |
| US-03 | Patient | Là bệnh nhân, tôi muốn nhận đề xuất một slot phù hợp và chấp nhận nó trong thời hạn quy định, để lịch của tôi được chuyển sang khung giờ sớm hơn. | Lấp slot nhanh; bệnh nhân chủ động | Q3, Q4, Q5, Q7, Q9 |
| US-04 | Patient | Là bệnh nhân, tôi muốn từ chối một đề xuất mà không mất lịch hiện tại, để giữ lịch cũ khi giờ mới không phù hợp. | Bảo vệ lịch hiện có; tránh ép buộc | Q6 |
| US-05 | Patient | Là bệnh nhân, tôi muốn được thông báo khi có đề xuất, khi đề xuất hết hạn hoặc khi lịch thay đổi, để không bỏ lỡ cơ hội hay bị bất ngờ. | Giảm lỡ slot; trải nghiệm tốt hơn | Q10 |

## Medical Staff

| ID | Actor | User Story | Business Value | Assumption / Open Question |
| --- | --- | --- | --- | --- |
| US-06 | Medical Staff | Là nhân viên, tôi muốn khi một lịch bị hủy, hệ thống tự tìm bệnh nhân phù hợp trong danh sách chờ và gửi đề xuất, để tôi không phải rà và gọi điện thủ công. | Lõi của tính năng; giảm công điều phối, rút ngắn thời gian lấp slot | Q1, Q2, Q8, Q13, Q18 |
| US-07 | Medical Staff | Là nhân viên, tôi muốn xem danh sách chờ theo bác sĩ/ngày cùng các đề xuất đang mở và kết quả của chúng, để theo dõi việc điều phối. | Kiểm soát, dấu vết | Q16 |
| US-08 | Medical Staff | Là nhân viên, tôi muốn thêm bệnh nhân vào danh sách chờ hộ, hủy một đề xuất đang mở hoặc gán slot thủ công (kèm lý do), để xử lý ca đặc biệt hoặc bệnh nhân không dùng được ứng dụng. | Giữ quyền con người quyết định; phủ ngoại lệ | Q1, Q11 |
| US-09 | Medical Staff | Là nhân viên, tôi muốn được báo khi một slot không tìm được người phù hợp hoặc tất cả đề xuất đều hết hạn, để xử lý bằng cách khác. | Không để slot trống âm thầm | Q5, Q6, Q10 |

## Doctor

| ID | Actor | User Story | Business Value | Assumption / Open Question |
| --- | --- | --- | --- | --- |
| US-10 | Doctor | Là bác sĩ, tôi muốn được thông báo khi lịch của tôi thay đổi do chuyển/lấp slot, để chuẩn bị ca khám đúng. | Hỗ trợ BR-04; giảm sai sót | Q10, Q12 (bác sĩ không đăng nhập, kênh nào) |

## System Administrator

| ID | Actor | User Story | Business Value | Assumption / Open Question |
| --- | --- | --- | --- | --- |
| US-11 | System Administrator | Là quản trị viên, tôi muốn cấu hình các tham số của tính năng (thời hạn phản hồi, số mục chờ tối đa, ngưỡng sát giờ), để bệnh viện điều chỉnh mà không cần sửa mã. | Linh hoạt vận hành | Q5, Q14, Q15; hiện **chưa có vai trò Admin** (Q12) |
| US-12 | System Administrator | Là quản trị viên, tôi muốn xem báo cáo hiệu quả (thời gian lấp slot, tỷ lệ lấp, số đề xuất bị từ chối/hết hạn), để đánh giá mục tiêu kinh doanh. | Đo Success Criteria | Q17 |

## Gợi ý cắt MVP (chỉ là gợi ý để vào bước Prioritization)

Luồng tối thiểu để lấp slot từ đầu đến cuối: **US-01 → US-06 → US-03 → US-04**, cộng US-05 ở mức trong ứng dụng và US-08 để nhân viên can thiệp. US-10, US-11, US-12 phụ thuộc Open Question lớn hoặc cần vai trò mới.

## Human Checkpoint

- [ ] Actor rõ ràng; Doctor/Admin chấp nhận không đăng nhập hoặc cần mở thêm vai trò?
- [ ] Không có giải pháp kỹ thuật lẫn trong story
- [ ] Mỗi story phát triển và kiểm thử độc lập được
- [ ] Không có business rule chưa xác nhận ngầm trong story
- [ ] Không trùng lặp: US-02 và US-07 chỉ khác actor/phạm vi; US-04 và US-03 là hai kết quả của cùng một đề xuất nhưng giữ riêng để test độc lập
- [ ] Phê duyệt backlog trước khi viết AC
