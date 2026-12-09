# BusinessRules.md — Bước 2: Requirement Clarification Log + Business Rules

> Cột "Đề xuất mặc định" là **đề xuất của AI/nhóm để có cái làm việc tiếp**, KHÔNG phải quyết định của stakeholder. Status `Proposed` = chờ xác nhận. Chỉ `Confirmed` mới được coi là Business Rule.

## A. Business Rules đã có (trích từ đề bài, được coi là Confirmed)

| ID | Rule | Ghi chú đối chiếu code |
| --- | --- | --- |
| BR-01 | Một lịch khám chỉ thuộc 1 bác sĩ | Đúng (slot → doctor) |
| BR-02 | Một bệnh nhân không được đặt hai lịch trùng giờ | **Chưa được code cưỡng chế** |
| BR-03 | Một slot tối đa một bệnh nhân | Có: row lock + unique index |
| BR-04 | Lịch đã xác nhận phải thông báo cho bác sĩ | Chưa có luồng thông báo |
| BR-05 | Nhân viên có thể đổi lịch | Chưa có API đổi lịch |
| BR-06 | Bệnh nhân chỉ có thể hủy lịch (không tự đổi) | Đúng |
| BR-07 | Chỉ đặt được slot `available`; slot đã đặt trả 409 | Có |
| BR-08 | Đặt thành công: appointment `booked`, slot `booked`. Hủy: appointment `cancelled`, slot `available` | Có |
| BR-09 | Bệnh nhân chỉ hủy lịch của mình; nhân viên hủy của bất kỳ ai | Có |
| BR-10 | Chỉ nhân viên xác nhận (`booked`→`confirmed`); `cancelled` là trạng thái cuối | Có |
| BR-11 | Không mở lại slot còn lịch hoạt động; muốn giải phóng phải hủy lịch | Có |
| BR-12 | Chỉ có 2 vai trò: patient, staff; bác sĩ không đăng nhập | Có |

## B. Requirement Clarification Log

| ID | Thông tin còn thiếu | Câu hỏi cần làm rõ | Vì sao quan trọng | Stakeholder | Đề xuất mặc định (chưa xác nhận) | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Q1 | Quy tắc chọn bệnh nhân khi có nhiều người phù hợp | Ưu tiên theo tiêu chí nào: khẩn cấp lâm sàng, thời điểm đăng ký, khoảng cách ngày hẹn hiện tại, loại khám? Ai quyết định mức khẩn cấp? | Quyết định công bằng và là lõi của tính năng; ảnh hưởng thuật toán, dữ liệu cần lưu | Medical Staff, Ban quản lý | Thời điểm đăng ký (FIFO). Khẩn cấp chỉ khi nhân viên gán thủ công | Open |
| Q2 | Điều kiện "phù hợp" của một slot với bệnh nhân | Phải cùng bác sĩ, hay chỉ cùng chuyên khoa? Có giới hạn ngày/giờ mong muốn? Phải sớm hơn lịch hiện có? Khớp loại khám in_person/online? | Xác định phạm vi tìm kiếm và dữ liệu bệnh nhân phải khai báo | Medical Staff, Patient | Cùng bác sĩ và cùng loại khám; khung ngày do bệnh nhân chọn | Open |
| Q3 | Bệnh nhân chờ để làm gì | Chờ để **đổi** từ lịch đã có sang sớm hơn, hay chờ vì **chưa có lịch nào**? Hay cả hai? | Quyết định có phải hủy lịch cũ khi nhận slot mới, và liên quan BR-02 | Medical Staff | Cả hai; nếu đang có lịch thì lịch cũ được hủy khi chấp nhận slot mới | Open |
| Q4 | Cơ chế chấp nhận/từ chối | Slot được **gán tự động** hay chỉ **đề xuất** và chờ bệnh nhân xác nhận? Phản hồi qua kênh nào? | Quyết định trạng thái trung gian, thông báo, kiểm thử | Medical Staff, Patient | Đề xuất rồi chờ xác nhận, không tự gán | Open |
| Q5 | Thời gian chờ phản hồi | Bao lâu thì đề xuất hết hạn? Có đổi theo mức gấp (slot sát giờ khám ngắn hơn)? | Điều kiện timeout, ảnh hưởng tốc độ lấp slot | Medical Staff, Ban quản lý | Hết hạn sau 30 phút, rút ngắn nếu slot trong vòng 24 giờ | Open |
| Q6 | Bệnh nhân từ chối hoặc không phản hồi | Có bị trừ ưu tiên hay giữ nguyên vị trí? Giới hạn số lần từ chối? | Công bằng; tránh người dùng spam | Medical Staff | Từ chối: giữ vị trí. Hết hạn 2 lần liên tiếp: gỡ khỏi danh sách | Open |
| Q7 | Nhiều slot cùng khả dụng cho một bệnh nhân | Đề xuất slot sớm nhất, gần lịch cũ nhất, hay cho bệnh nhân chọn trong danh sách? | Ảnh hưởng UI và số đề xuất song song | Patient, Medical Staff | Slot sớm nhất; một bệnh nhân chỉ giữ một đề xuất mở tại một thời điểm | Open |
| Q8 | Một slot cho nhiều người cùng lúc | Đề xuất lần lượt từng người, hay gửi nhiều người và ai nhận trước thì được? | Quyết định tránh xung đột (BR-03) và độ nhanh | Medical Staff, kiến trúc sư | Lần lượt từng người | Open |
| Q9 | Xung đột lịch | Khi bệnh nhân đã có lịch khác trùng giờ với slot đề xuất thì xử lý thế nào (BR-02)? | Nếu bỏ sót sẽ vi phạm BR-02 | Medical Staff | Không đề xuất slot trùng giờ với lịch đang hoạt động khác | Open |
| Q10 | Thông báo | Gửi qua kênh nào (SMS, email, push, trong ứng dụng)? Ai nhận (bệnh nhân, bác sĩ, nhân viên)? Nội dung gì? Có kênh sẵn có chưa? | Hệ thống hiện chưa có hạ tầng thông báo; ảnh hưởng chi phí và phạm vi | Ban quản lý, CNTT | Trong ứng dụng cho MVP; SMS/email để sau | Open |
| Q11 | Vai trò của nhân viên | Nhân viên có được thêm bệnh nhân vào danh sách chờ hộ, ghi đè thứ tự, hủy đề xuất, gán thẳng slot? Khi nào? | Quyền/trách nhiệm; đề bài nói "tự động" nhưng nhân viên vẫn chịu trách nhiệm | Medical Staff | Nhân viên được thêm hộ, xem, hủy đề xuất, gán thủ công (ghi lại lý do) | Open |
| Q12 | Vai trò bác sĩ và Admin | Bác sĩ có cần được thông báo hoặc phê duyệt khi lịch đổi? Có tài khoản cho bác sĩ/Admin không (hiện BR-12 chỉ có 2 vai trò)? | Có thể mâu thuẫn BR-12 | Ban quản lý, Doctor | Bác sĩ chỉ nhận thông báo, không đăng nhập; chưa thêm vai trò Admin | Open |
| Q13 | Nguồn slot trống | Ngoài hủy lịch, có xử lý bác sĩ đổi lịch làm việc hoặc bệnh viện điều chỉnh kế hoạch (nhiều lịch bị ảnh hưởng cùng lúc) không? | Quyết định phạm vi MVP | Ban quản lý | MVP chỉ xử lý hủy lịch | Open |
| Q14 | Slot sát giờ khám | Có thời gian tối thiểu trước giờ khám để còn đề xuất? Slot đã qua? | Tránh đề xuất không thực hiện được | Medical Staff | Không đề xuất khi còn dưới 2 giờ (cần xác nhận) | Open |
| Q15 | Vòng đời danh sách chờ | Một bệnh nhân được chờ tối đa bao nhiêu mục? Tự hết hạn khi nào? Khi bệnh nhân hủy lịch gốc thì sao? | Ngăn dữ liệu rác, ngăn lạm dụng | Medical Staff | Tối đa 3 mục chờ; hết hạn khi qua ngày mong muốn | Open |
| Q16 | Quyền riêng tư | Thông tin nào của bệnh nhân khác được hiện cho nhân viên/bệnh nhân? Dữ liệu y tế (lý do khám, mức khẩn cấp) có lưu không? Quy định áp dụng? | Rủi ro pháp lý; hiện không có auth thật | CNTT/bảo mật, pháp chế | Chỉ lưu dữ liệu tối thiểu; bệnh nhân chỉ thấy vị trí của mình | Open |
| Q17 | Tiêu chí đo thành công | Đo gì, baseline hiện tại, ngưỡng đạt? | Cần để kiểm chứng mục tiêu | Ban quản lý | Thời gian lấp slot, tỷ lệ lấp slot, số cuộc gọi thủ công | Open |
| Q18 | Slot "bận" do nhân viên đặt | Slot `booked` không có lịch hẹn (đánh dấu bận) có được tính là slot trống khi mở lại để chạy tính năng không? | Code hiện dùng `slots.status` cho cả hai nghĩa | Medical Staff | Mở lại thủ công vẫn kích hoạt tìm bệnh nhân chờ | Open |

## C. Business Rules mới đề xuất (CHƯA là rule — chỉ thành rule khi Q tương ứng được xác nhận)

| ID | Đề xuất | Phụ thuộc |
| --- | --- | --- |
| PR-01 | Một slot trống chỉ được đề xuất cho một bệnh nhân tại một thời điểm | Q8 |
| PR-02 | Đề xuất hết hạn sau N phút; hết hạn coi như không phản hồi | Q5, Q6 |
| PR-03 | Không đề xuất slot trùng giờ với lịch hoạt động khác của bệnh nhân | Q9, BR-02 |
| PR-04 | Thứ tự chọn mặc định theo thời điểm đăng ký | Q1 |
| PR-05 | Mọi thay đổi trạng thái (đề xuất, chấp nhận, từ chối, hết hạn, gán tay) được ghi lại | Q11, Q16 |
