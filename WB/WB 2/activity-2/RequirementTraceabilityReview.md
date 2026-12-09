# RequirementTraceabilityReview.md — Bước 5.2: Requirement Traceability Matrix

**Có** = thiết kế phủ đủ; **Một phần** = phủ nhưng còn Open Question; **Chưa có** = chưa thiết kế.

## 1. User Story

| Requirement | Component | Status | Notes |
| --- | --- | --- | --- |
| US-01 Đăng ký chờ | `waitlistService`, `POST /waitlist`, `matchEntry` | Có | Giới hạn và khóa trùng phụ thuộc Q15; ghép ngay phụ thuộc I-14 |
| US-02 Xem/rút mục chờ | `GET /my-waitlist`, `POST /waitlist/:id/cancel` | Có | Không hiện vị trí hàng chờ (Q16) |
| US-03 Chấp nhận offer | `offerService.accept` | Có | Xử lý lịch cũ phụ thuộc Q3 |
| US-04 Từ chối offer | `offerService.decline` | Một phần | Vị trí sau khi từ chối chờ Q6 |
| US-05 Thông báo | `notifications` + API | Một phần | Chỉ trong ứng dụng (Q10) |
| US-06 Tự tìm và đề xuất | 4 điểm kích hoạt + `matchSlot`, sweeper | Có | Q1, Q2, Q8, Q14 chưa chốt |
| US-07 Nhân viên xem | `GET /waitlist`, `GET /offers` | Có (Sau MVP) | — |
| US-08 Nhân viên can thiệp | Đăng ký hộ, `GET /patients`, hủy offer | Một phần (Sau MVP) | Gán thủ công slot cho mục chờ chưa thiết kế (Q11) |
| US-09 Báo slot không có người nhận | — | Chưa có | Slot vẫn hiện trong danh sách slot của nhân viên; chưa có thông báo riêng |
| US-10 Thông báo bác sĩ | — | Chưa có | Bác sĩ không đăng nhập (Q12) |
| US-11 Cấu hình | Biến môi trường | Một phần | Không có giao diện Admin |
| US-12 Báo cáo | Cột thời điểm trên offer | Một phần | Có thể truy vấn SQL; chưa có API |

## 2. Acceptance Criteria

| AC | Thiết kế | Status |
| --- | --- | --- |
| AC-01.1, 01.3, 01.4, 01.6 | `waitlistService`, index, `requireRole` | Có |
| AC-01.2 | `current_appointment_id` | Một phần (Q3) |
| AC-01.5 | `WAITLIST_MAX_OPEN_ENTRIES` | Một phần (Q15) |
| AC-06.1, 06.4, 06.5, 06.6, 06.7 | `matchSlot`, sweeper, index, `bookAppointment` | Có |
| AC-06.2 | Điều kiện BR-02 trong truy vấn chọn | Có (chỉ cho luồng waitlist) |
| AC-06.3 | Không tạo offer; slot vẫn trống | Một phần: chưa báo nhân viên (US-09) |
| AC-06.8 | Ngưỡng `OFFER_MIN_LEAD_MINUTES` | Một phần (Q14, K-07) |
| AC-03.1–03.8 | `offerService.accept`, thứ tự khóa, kiểm thời gian | Có |

## 3. Business Rules

| Rule | Thiết kế | Status |
| --- | --- | --- |
| BR-02 không trùng giờ | Kiểm trong hàm chọn và trong `accept` | Một phần: **luồng đặt thường vẫn chưa cưỡng chế** (R-01) |
| BR-03 | Khóa slot + index cũ + offer mở mỗi slot | Có |
| BR-05/BR-06 | Bệnh nhân tự chấp nhận để đổi lịch | **Mâu thuẫn chưa giải quyết** (R-02) |
| BR-07, BR-08, BR-09, BR-11, BR-12 | Giữ nguyên | Có |
| BR-10 | Lịch mới ở `booked`, nhân viên xác nhận | Một phần (lịch cũ đã `confirmed` thì sao?) |
| BR-04 | — | Chưa có |

## 4. Tổng kết

| Loại | Nội dung |
| --- | --- |
| Missing Requirements | NFR có số đo (thời gian từ slot trống tới offer); US-09; US-10 |
| Missing Acceptance Criteria | Đã bổ sung vào `Activity1/AcceptanceCriteria.md`: AC-06.9…06.13, AC-01.7, AC-03.9, AC-03.10 (chưa được stakeholder phê duyệt) |
| Missing Business Rules | Q8 (chặn đặt trực tiếp); Q6 (phạt hết hạn); quy tắc khi lịch cũ đã `confirmed` |
| Unused Components | Không có. Đã bỏ outbox và bảng nhật ký vì không có requirement MVP tương ứng |
| Open Questions | Q1, Q2, Q3, Q5, Q6, Q8, Q11, Q14, Q15, Q16 |
| Improvement Suggestions | Chốt Q3/Q5/Q8 trước khi cài; cân nhắc cưỡng chế BR-02 cho luồng đặt thường; thêm các AC còn thiếu vào `Activity1/AcceptanceCriteria.md` |

## Human checkpoint
- [ ] US Must (01, 03, 04, 06) có component đầy đủ
- [x] Các AC thiếu ở mục 4 đã được bổ sung vào Activity 1 (chờ phê duyệt)
- [ ] R-01, R-02 có quyết định
- [ ] Không còn component dư
