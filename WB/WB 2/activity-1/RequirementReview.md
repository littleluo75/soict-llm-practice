# RequirementReview.md — Bước 5: Requirement Review & Gap Analysis

> Chỉ nêu vấn đề, tác động và câu hỏi cần xác nhận. Không sửa Business Rule. Đối chiếu với code thực tế của repo MedBook-Case-Study-Base.

| ID | Loại | Mô tả | Mức độ | Đề xuất xử lý | Human cần quyết định |
| --- | --- | --- | --- | --- | --- |
| R-01 | Conflict | BR-02 (không đặt hai lịch trùng giờ) chưa được code cưỡng chế, trong khi AC-06.2 và AC-03.1 dựa vào nó. Tính năng mới có thể tạo ra lịch trùng giờ. | High | Hỏi có cưỡng chế BR-02 cho cả luồng đặt thường không, hay chỉ cho luồng waitlist | □ |
| R-02 | Conflict | BR-05/BR-06 nói chỉ nhân viên đổi lịch, bệnh nhân chỉ hủy. US-03 cho bệnh nhân tự chấp nhận để chuyển lịch. Hiện cũng **không có API đổi lịch**. | High | Xác nhận chấp nhận đề xuất có tính là "đổi lịch" do bệnh nhân thực hiện không; nếu không thì nhân viên phải duyệt | □ |
| R-03 | Missing | Không có hạ tầng thông báo (BR-04 cũng chưa có). US-05, US-09, US-10 và các AC timeout/chấp nhận đều giả định thông báo. | High | Chốt kênh cho MVP (Q10); nếu chỉ trong ứng dụng thì cần nơi lưu thông báo | □ |
| R-04 | Missing | Không có cơ chế chạy theo thời gian (hết hạn đề xuất AC-06.5). Server chỉ chạy request/response; không có scheduler. | High | Quyết định cách xử lý hết hạn (kiểm khi truy cập hay tác vụ nền); ảnh hưởng độ chính xác của "hết hạn" | □ |
| R-05 | Ambiguous | `slots.status='booked'` được dùng cho cả "đã có lịch" và "nhân viên đánh dấu bận". Không thể suy ra slot vừa được giải phóng chỉ từ trạng thái slot. | High | Xác nhận Q18; có thể cần trạng thái/kiểu giữ chỗ riêng cho slot đang được đề xuất (xem R-06) | □ |
| R-06 | Conflict | AC-06.1 muốn slot không bị người khác đặt trong lúc đề xuất mở, nhưng BR-07/BR-08 chỉ biết `available`/`booked`; giữ slot sẽ thêm trạng thái mới hoặc làm lệch với `appointments`. | High | Hỏi có giữ chỗ khi đề xuất mở không (Q8); tác động lớn lên mô hình dữ liệu | □ |
| R-07 | Ambiguous | "Bệnh nhân phù hợp", "ưu tiên", "khẩn cấp" chưa có định nghĩa (Q1, Q2). Thuật toán chọn không thể kiểm thử khi chưa có tiêu chí. | High | Chốt Q1, Q2 trước thiết kế thuật toán | □ |
| R-08 | Missing | Doctor và Admin là actor trong đề bài nhưng BR-12 chỉ có patient/staff. US-10, US-11, US-12 cần tài khoản/kênh chưa tồn tại. | Medium | Quyết định có thêm vai trò hay giữ out of scope cho MVP | □ |
| R-09 | Missing | Thiếu yêu cầu phi chức năng: thời gian từ slot trống đến đề xuất, số bệnh nhân chờ tối đa, tải đồng thời, tính bền khi server khởi động lại giữa lúc đề xuất đang mở. | Medium | Đưa ra mục tiêu NFR có số đo (Q17) | □ |
| R-10 | Missing | Privacy/Security: auth hiện chỉ là header giả lập, mật khẩu chữ thường; danh sách chờ chứa dữ liệu y tế/định danh. Thiếu quy định ai xem được gì (Q16). | High | Xác nhận phạm vi demo vs thật; quy tắc hiển thị tối thiểu; có lưu mức khẩn cấp hay không | □ |
| R-11 | Fairness | FIFO có thể thiên vị người dùng thành thạo; "khẩn cấp" do nhân viên gán có thể thiếu minh bạch; từ chối/không phản hồi bị phạt chưa rõ (Q6). Nhân viên gán tay có thể vượt hàng. | Medium | Chốt quy tắc và yêu cầu ghi lại lý do ghi đè (PR-05) | □ |
| R-12 | Ambiguous | Trường hợp nguồn slot trống ngoài hủy lịch (bác sĩ đổi lịch, điều chỉnh kế hoạch) có thuộc phạm vi không (Q13). Tiêu đề "Dynamic Rescheduling" gợi ý có, nhưng story hiện chỉ phủ hủy lịch. | Medium | Xác nhận phạm vi MVP | □ |
| R-13 | Edge case | Chưa xử lý: bệnh nhân hủy lịch gốc khi đang có đề xuất mở; slot được mở lại thủ công bởi nhân viên; đề xuất cho slot sau đó bị nhân viên đánh dấu bận; bệnh nhân bị xóa; nhiều đề xuất cho cùng một bệnh nhân. | Medium | Bổ sung AC cho các ca này sau khi chốt Q | □ |
| R-14 | Overlap | US-02 và US-07 chồng chéo (cùng xem danh sách chờ); US-08 chứa ba hành vi (thêm hộ, hủy đề xuất, gán tay). | Low | Tách US-08 thành các story nhỏ hơn nếu cần kiểm thử độc lập | □ |
| R-15 | Misfit hệ thống | Booking dùng transaction + `FOR UPDATE` trên slot; luồng chấp nhận (AC-03.1) cần khóa nhiều hàng (slot cũ, slot mới, lịch cũ, đề xuất) và có thể khóa theo thứ tự khác dẫn tới deadlock. Hiện `confirmAppointment` và `updateSlot` không có khóa. | Medium | Ghi vào đầu vào Activity 2 để thiết kế thứ tự khóa | □ |
| R-16 | Missing | Chưa có yêu cầu kiểm toán/nhật ký (ai gán, ai hủy đề xuất, lý do). `data-model.md` mục 8 cũng ghi thiếu nhật ký thao tác. | Medium | Xác nhận có bắt buộc nhật ký trong MVP | □ |
| R-17 | Assumption | Giá trị mặc định (30 phút, 2 giờ, tối đa 3 mục chờ…) chỉ là đề xuất, chưa ai xác nhận; AC dùng `N`. | Medium | Giữ là tham số cấu hình đến khi được chốt | □ |

### Bổ sung sau khi rà Activity 2

| ID | Loại | Mô tả | Mức độ | Đề xuất xử lý | Human cần quyết định |
| --- | --- | --- | --- | --- | --- |
| R-18 | Missing | Slot trống còn đến từ việc nhân viên tạo slot mới và mở lại slot, không chỉ từ hủy lịch. US-06 chỉ nói tới hủy lịch | High | Đã thêm AC-06.9, AC-06.10; xác nhận Q13, Q18 | □ |
| R-19 | Missing | Bệnh nhân đăng ký chờ khi đã có slot trống phù hợp sẽ không bao giờ nhận offer nếu chỉ ghép khi slot được giải phóng | High | Đã thêm AC-01.7; chọn tạo offer ngay hay từ chối đăng ký | □ |
| R-20 | Missing | Danh sách và số đếm slot trống hiện vẫn tính cả slot đang giữ cho offer | High | Đã thêm AC-06.11 | □ |
| R-21 | Missing | Nhân viên chặn hoặc đổi giờ slot đang có offer chưa có quy tắc | Medium | Đã thêm AC-06.12, AC-06.13 | □ |
| R-22 | Missing | Nhân viên đăng ký chờ hộ cần chọn bệnh nhân, nhưng hệ thống không có API liệt kê bệnh nhân | Medium | Thêm API tối thiểu cho staff; xem xét quyền riêng tư (Q16) | □ |

## Tóm tắt

- **Chặn thiết kế (High):** R-01…R-07, R-10. Nên có quyết định của stakeholder trước khi chọn kiến trúc, đặc biệt R-05/R-06 (mô hình trạng thái slot) và R-04 (hết hạn theo thời gian).
- **Điểm AI không tự quyết được:** quy tắc ưu tiên/công bằng, phạm vi vai trò, mức chấp nhận rủi ro dữ liệu y tế.

## Human Checkpoint

- [ ] Các mục mâu thuẫn (R-01, R-02, R-06) có quyết định
- [ ] Assumption/Open Question còn lại đã ghi nhận rõ
- [ ] US và AC nhất quán sau khi xử lý
- [ ] NFR quan trọng đã được xem xét
- [ ] Rủi ro Security/Privacy/Fairness đã đánh giá
- [ ] Requirement sẵn sàng cho Architecture Design
