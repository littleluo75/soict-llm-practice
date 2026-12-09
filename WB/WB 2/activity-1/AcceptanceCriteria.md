# AcceptanceCriteria.md — Bước 4: Acceptance Criteria cho 3 User Story quan trọng nhất

Ba story được chọn: **US-06** (tự tìm và đề xuất), **US-03** (chấp nhận đề xuất), **US-01** (đăng ký chờ). Đây là luồng tối thiểu để tính năng có giá trị. Ghi chú **[OQ-Qn]** nghĩa là giá trị/hành vi phụ thuộc câu hỏi Open trong BusinessRules.md; con số `N` chưa được xác nhận.

---

## US-01 — Bệnh nhân đăng ký vào danh sách chờ

| AC ID | Loại | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-01.1 | Happy Path | Bệnh nhân An đăng nhập; bác sĩ B tồn tại; An chưa chờ bác sĩ B | An đăng ký chờ bác sĩ B với khoảng ngày hợp lệ | Hệ thống tạo mục chờ trạng thái `waiting` ghi nhận thời điểm đăng ký; An thấy mục đó trong danh sách chờ của mình |
| AC-01.2 | Alternative | An đã có lịch `booked` với bác sĩ B | An đăng ký chờ cùng bác sĩ B để đổi sớm hơn **[OQ-Q3]** | Mục chờ được tạo và liên kết với lịch hiện có; lịch hiện có vẫn nguyên cho tới khi An chấp nhận một đề xuất |
| AC-01.3 | Exception (trùng) | An đã có một mục chờ đang `waiting` cho bác sĩ B cùng khoảng ngày | An đăng ký lại | Hệ thống từ chối, báo mục chờ đã tồn tại; không tạo bản ghi thứ hai |
| AC-01.4 | Exception (dữ liệu sai) | An chọn ngày kết thúc trước ngày bắt đầu, hoặc ngày đã qua, hoặc bác sĩ không tồn tại | An gửi đăng ký | Hệ thống trả lỗi xác thực rõ ràng, không tạo mục chờ |
| AC-01.5 | Exception (giới hạn) | An đã đạt số mục chờ tối đa N **[OQ-Q15]** | An đăng ký thêm | Hệ thống từ chối và nêu giới hạn |
| AC-01.6 | Phân quyền | Một nhân viên hoặc người chưa đăng nhập | Gọi chức năng đăng ký chờ cho chính họ như bệnh nhân | Bị từ chối (đúng vai trò); nhân viên chỉ đăng ký hộ qua US-08 |

---

## US-06 — Hệ thống tìm bệnh nhân phù hợp khi lịch bị hủy

| AC ID | Loại | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-06.1 | Happy Path | Slot S của bác sĩ B đang thuộc lịch của Bình; Chi và Dũng đang `waiting` cho B, Chi đăng ký trước | Bình (hoặc nhân viên) hủy lịch của Bình | Lịch Bình `cancelled`, slot S về `available`; hệ thống tạo **một** đề xuất cho Chi (người đứng đầu theo quy tắc **[OQ-Q1]**), trạng thái `offered`, có thời hạn hết hạn; Dũng chưa nhận đề xuất; slot S không hiện là đặt được bởi người khác trong lúc đề xuất mở **[OQ-Q8]** |
| AC-06.2 | Alternative | Cả Chi và Dũng đều phù hợp nhưng Chi đã có lịch trùng giờ với S | Slot S được giải phóng | Chi bị bỏ qua (BR-02), đề xuất đi cho Dũng; việc bỏ qua được ghi lại |
| AC-06.3 | Exception (không có ai) | Không có bệnh nhân `waiting` phù hợp với S | Slot S được giải phóng | Slot S về `available` như hiện tại, mọi người đặt thường được; không đề xuất nào được tạo; nhân viên được báo slot chưa có người nhận **[OQ-Q10]** |
| AC-06.4 | Từ chối | Đề xuất của S đang mở cho Chi | Chi từ chối | Đề xuất `declined`; hệ thống chuyển đề xuất sang người kế tiếp (Dũng); vị trí của Chi theo **[OQ-Q6]** |
| AC-06.5 | Timeout | Đề xuất cho Chi đã mở quá thời hạn N phút **[OQ-Q5]** mà Chi không phản hồi | Hết thời hạn | Đề xuất `expired`; hệ thống tự chuyển cho người kế tiếp; nếu hết người thì xử lý như AC-06.3 |
| AC-06.6 | Conflict | Trong lúc đề xuất cho Chi đang mở, người khác đặt trực tiếp S | Việc đặt xảy ra | Chỉ một trong hai thành công (BR-03); nếu đề xuất thua, nó chuyển `expired`/`unavailable` và Chi được thông báo; không có hai lịch hoạt động cho S. Nếu slot bị chặn đặt trực tiếp khi có đề xuất thì đặt trực tiếp trả 409 **[OQ-Q8]** |
| AC-06.7 | Đồng thời | Hai lịch bị hủy cùng lúc ở hai slot, cùng một bệnh nhân Chi đứng đầu cả hai | Cả hai slot được giải phóng cùng lúc | Chi chỉ nhận **một** đề xuất mở tại một thời điểm **[OQ-Q7]**; slot còn lại đi tới người kế tiếp |
| AC-06.8 | Dữ liệu | Slot S đã qua giờ hoặc còn dưới ngưỡng tối thiểu **[OQ-Q14]** | Slot S được giải phóng | Không tạo đề xuất |

---

## US-03 — Bệnh nhân chấp nhận đề xuất

| AC ID | Loại | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-03.1 | Happy Path | Chi có đề xuất `offered` cho slot S còn hạn; S `available`; Chi có lịch cũ L tại slot S0 | Chi chấp nhận | Trong **một giao dịch**: lịch mới của Chi tại S `booked`, slot S `booked`, lịch cũ L `cancelled`, S0 về `available` **[OQ-Q3]**; đề xuất `accepted`; Chi nhận xác nhận; S0 tiếp tục chạy US-06 |
| AC-03.2 | Alternative | Chi chưa có lịch nào (chỉ đang chờ) | Chi chấp nhận | Tạo lịch mới tại S; không có lịch cũ nào bị hủy |
| AC-03.3 | Từ chối | Đề xuất còn hạn | Chi chọn từ chối | Lịch cũ của Chi giữ nguyên; đề xuất `declined`; slot chuyển cho người kế tiếp (xem AC-06.4) |
| AC-03.4 | Timeout | Quá hạn trước khi Chi bấm | Chi chấp nhận sau hạn | Hệ thống từ chối, báo đề xuất đã hết hạn; không tạo lịch; lịch cũ giữ nguyên |
| AC-03.5 | Conflict (slot không còn) | S đã bị người khác đặt hoặc nhân viên đánh dấu bận | Chi chấp nhận | Hệ thống báo slot không còn khả dụng (409); không tạo lịch; lịch cũ giữ nguyên; đề xuất `unavailable` |
| AC-03.6 | Exception (dữ liệu/ quyền) | Đề xuất thuộc về người khác, hoặc id không tồn tại, hoặc đã `accepted`/`declined` | Chi gọi chấp nhận | 403 / 404 / 409 tương ứng; không thay đổi dữ liệu |
| AC-03.7 | Lỗi giữa chừng | Một bước trong giao dịch thất bại | Chi chấp nhận | Toàn bộ được hoàn tác: không có lịch mới nửa vời, lịch cũ không bị mất |
| AC-03.8 | Lặp | Chi bấm chấp nhận hai lần liên tiếp | Hai yêu cầu đến | Chỉ một lịch được tạo; yêu cầu thứ hai nhận 409 |

---

## AC bổ sung sau khi rà Activity 2

Các AC dưới đây được thêm khi đối chiếu thiết kế với code thực tế (xem `Activity2/RequirementTraceabilityReview.md` và `Activity2/ImpactAnalysis.md`). Chưa được stakeholder phê duyệt.

| AC ID | Story | Loại | Given | When | Then |
| --- | --- | --- | --- | --- | --- |
| AC-06.9 | US-06 | Alternative (nguồn slot) | Chi đang `waiting` cho bác sĩ B, khoảng ngày chứa ngày D | Nhân viên tạo slot mới của bác sĩ B vào ngày D | Hệ thống tạo offer cho Chi như AC-06.1 **[OQ-Q13]** |
| AC-06.10 | US-06 | Alternative (nguồn slot) | Slot S đang bị nhân viên chặn, không có lịch; Chi đang chờ phù hợp | Nhân viên mở lại S | Hệ thống tạo offer cho Chi **[OQ-Q18]** |
| AC-06.11 | US-06 | Hiển thị | Slot S đang có offer mở cho Chi | Bệnh nhân khác xem danh sách slot trống hoặc số slot trống của bác sĩ | S không xuất hiện và không được đếm |
| AC-06.12 | US-06 | Exception | Slot S đang có offer mở cho Chi | Nhân viên chặn S | Offer chuyển `unavailable`; Chi được thông báo; mục chờ của Chi trở lại `waiting` |
| AC-06.13 | US-06 | Exception | Slot S đang có offer mở | Nhân viên đổi giờ S | Hệ thống từ chối (409), giờ S không đổi **[Cần xác nhận]** |
| AC-01.7 | US-01 | Alternative | Bác sĩ B đã có slot trống, còn đủ thời gian, nằm trong khoảng ngày An chọn | An đăng ký chờ bác sĩ B | Hệ thống tạo offer ngay cho slot sớm nhất phù hợp **[Cần xác nhận: hoặc từ chối đăng ký và gợi ý đặt trực tiếp]** |
| AC-03.9 | US-03 | Edge | Chi có offer mở và mục chờ liên kết với lịch cũ L0 | Chi hủy L0 | Offer vẫn hiệu lực; mục chờ bỏ liên kết L0; nếu Chi chấp nhận thì chỉ tạo lịch mới **[Cần xác nhận]** |
| AC-03.10 | US-03 | Exception | Lịch mới đã tồn tại trên slot S (dữ liệu lệch) | Chi chấp nhận offer cho S | Hệ thống trả 409, không trả 500; lịch cũ của Chi giữ nguyên |

---

## Human Checkpoint

- [ ] Mỗi AC kiểm thử được, quan sát được (trạng thái, mã lỗi, bản ghi)
- [ ] Các AC có **[OQ-Q…]** đã được đánh dấu và sẽ cập nhật sau khi Q được xác nhận
- [ ] AC nhất quán với BR-02, BR-03, BR-08, BR-10, BR-11
- [ ] Giá trị `N` (thời hạn, giới hạn) chưa được chốt
- [ ] Phê duyệt trước khi sang Architecture Design
