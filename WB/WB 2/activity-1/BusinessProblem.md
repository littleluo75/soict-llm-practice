# BusinessProblem.md — Bước 1: Business Context & Business Problem Canvas

> Nguồn: đề WB-2 (Day 2) + code/doc của repo MedBook-Case-Study-Base. Nội dung chưa đủ căn cứ được đánh dấu **[Cần xác nhận]**. Chưa sinh User Story hay giải pháp ở bước này.

## 1. Business Context (tóm tắt)

**Hiện trạng.** MedBook cho bệnh nhân tìm bác sĩ → chọn ngày → đặt lịch → hệ thống kiểm tra → xác nhận → thông báo. Có 2 vai trò đăng nhập (patient, staff). Bác sĩ chỉ là dữ liệu, không đăng nhập. Slot có 2 trạng thái `available`/`booked`. Lịch hẹn có `booked`/`confirmed`/`cancelled`.

**Quy trình hủy lịch hiện tại (thủ công):**
Bệnh nhân hủy → slot trống → nhân viên gọi điện → tìm bệnh nhân khác → đổi lịch → thông báo.

**Chỗ đề bài mô tả khác với code thực tế (cần nhóm biết trước khi đi tiếp):**

| Đề bài nói hệ thống có | Thực tế trong repo | Ý nghĩa |
| --- | --- | --- |
| Đổi lịch, Thông báo lịch khám | Không có API/bảng/service nào cho đổi lịch hay thông báo | Cả hai là năng lực **mới phải xây**, không phải tái sử dụng |
| Danh sách chờ | Không có khái niệm waitlist; "danh sách chờ" hiện chỉ nằm ngoài hệ thống (nhân viên tự rà) | Cần nguồn dữ liệu mới |
| "Bệnh nhân không đặt hai lịch trùng giờ" | Không có kiểm tra này trong `bookAppointment` | Rule tồn tại trên giấy nhưng chưa được cưỡng chế |
| "Lịch đã xác nhận phải thông báo cho bác sĩ" | Không có luồng thông báo | Như trên |
| Actor gồm Doctor, Admin | Chỉ có `patient` và `staff` | Doctor/Admin chưa có tài khoản |
| Slot "đánh dấu bận" | Dùng `slots.status='booked'` không kèm appointment | Slot `booked` chưa chắc có lịch → không dùng được trạng thái slot để suy ra "slot vừa được giải phóng" |

## 2. Business Problem Canvas

| Mục | Nội dung |
| --- | --- |
| **Business Problem** | Khi lịch khám thay đổi (bệnh nhân hủy, bác sĩ đổi lịch, bệnh viện điều chỉnh kế hoạch), slot trống xuất hiện trong khi vẫn có bệnh nhân muốn khám sớm hơn. Nhân viên phải rà danh sách chờ, so sánh, gọi từng người, xử lý phản hồi và cập nhật lịch **hoàn toàn thủ công**, nên chậm và dễ sai. |
| **Pain Points** | **Bệnh nhân:** chờ lâu, không biết mình có trong danh sách chờ hay không, có thể lỡ slot sớm vì không được liên hệ kịp. **Nhân viên:** khối lượng gọi điện/đối chiếu lớn, dễ nhầm khi điều phối, khó công bằng và khó chứng minh. **Bác sĩ:** slot bỏ trống làm mất ca khám; lịch đổi nhưng thông tin tới bác sĩ không ổn định **[Cần xác nhận]** nỗi đau cụ thể của bác sĩ, vì đề bài không nêu rõ. **Bệnh viện:** tỷ lệ sử dụng lịch thấp, chất lượng dịch vụ không đồng đều. |
| **Business Goal** | Xây chức năng *Dynamic Appointment Rescheduling & Waiting List Management* để: tự động xác định bệnh nhân phù hợp; đề xuất khung giờ phù hợp; giảm thời gian điều phối; tăng tỷ lệ sử dụng lịch khám; cải thiện trải nghiệm bệnh nhân. |
| **Stakeholders** | Patient (bị ảnh hưởng trực tiếp, vừa là người hủy vừa là người chờ); Medical Staff (người điều phối hiện tại); Doctor (nhận lịch, chịu ảnh hưởng khi trống/đổi); Admin / System Administrator (cấu hình, vận hành) **[Cần xác nhận]** có tài khoản hay không; Ban quản lý bệnh viện (chủ sở hữu mục tiêu sử dụng lịch); Bộ phận CNTT/bảo mật/pháp chế (dữ liệu y tế). |
| **Expected Value** | Giảm thời gian từ lúc slot trống đến lúc lấp lại; ít slot bỏ trống; giảm công gọi điện của nhân viên; bệnh nhân được khám sớm hơn; điều phối nhất quán, có dấu vết. |
| **In Scope** | (1) Ghi nhận bệnh nhân đang chờ một khung giờ sớm hơn/phù hợp hơn. (2) Phát hiện slot trống phát sinh khi hủy lịch. (3) Xác định bệnh nhân phù hợp và đề xuất slot cho họ. (4) Ghi nhận phản hồi chấp nhận/từ chối/hết hạn và cập nhật lịch tương ứng. (5) Thông báo cho các bên liên quan. (6) Nhân viên theo dõi và can thiệp thủ công. |
| **Out of Scope** (đề xuất, chờ xác nhận) | Tự động chẩn đoán mức khẩn cấp lâm sàng bằng AI; thanh toán/bảo hiểm; thay đổi cơ chế đăng nhập/tài khoản bác sĩ; trường hợp bác sĩ nghỉ hàng loạt (đổi lịch hàng loạt) **[Cần xác nhận]**; ứng dụng di động riêng. |
| **Constraints** | Giữ nguyên Business Rules hiện có (1 slot ≤ 1 bệnh nhân hoạt động, slot không mở lại khi còn lịch hoạt động, appointment `cancelled` là trạng thái cuối). Chỉ có 2 vai trò đăng nhập. Stack hiện tại: Express + PostgreSQL, không ORM, kiến trúc routes→services→repositories. Dữ liệu y tế/cá nhân phải được bảo vệ **[Cần xác nhận]** quy định áp dụng. Auth hiện là demo, không an toàn cho dữ liệu thật. Không có kênh gửi thông báo nào sẵn có. |
| **Success Criteria** | Có số đo trước/sau: thời gian trung bình từ lúc slot trống đến lúc được lấp; tỷ lệ slot bị hủy được lấp lại; số cuộc gọi thủ công mỗi ca hủy; tỷ lệ sử dụng lịch. **[Cần xác nhận]** ngưỡng mục tiêu cụ thể (ví dụ giảm X%) và cách đo baseline, vì đề bài chưa có số liệu hiện tại. |

## 3. Giả định đang dùng (chưa được stakeholder xác nhận)

- A1. "Danh sách chờ" là danh sách bệnh nhân **chủ động đăng ký** chờ slot sớm hơn, không phải suy ra tự động.
- A2. Slot trống chủ yếu phát sinh từ **hủy lịch**. Bác sĩ đổi lịch / bệnh viện điều chỉnh là nguồn thứ hai chưa rõ cách xử lý.
- A3. "Tự động" nghĩa là hệ thống đề xuất và quản lý quy trình; nhân viên vẫn giữ quyền can thiệp.

## 4. Human Checkpoint (cho nhóm tick)

- [ ] Business Context phản ánh đúng bài toán?
- [ ] Bảng chênh lệch "đề bài vs code" có làm thay đổi phạm vi không?
- [ ] Các giả định A1–A3 đã được xác nhận với stakeholder?
- [ ] Canvas đủ để chuyển sang Requirement Clarification?
