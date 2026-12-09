# ImpactAnalysis.md — Bước 1: Task-specific Context & Impact Analysis

> Đầu vào: `Activity1/*.md`, code và tài liệu của repo `MedBook-Case-Study-Base` (`doc/prod.md`, `doc/backend-flows.md`, `doc/data-model.md`, ADR-001…007, `tests/regression-core.test.js`). Không đề xuất kiến trúc ở bước này. Nội dung chưa chắc chắn ghi **Cần xác nhận**.

## 1. Task-specific Context

### 1.1 Requirement được chọn

| Nhóm | Mục | Lý do chọn |
| --- | --- | --- |
| MVP (Must) | US-01, US-03, US-04, US-06 | Luồng lấp slot tối thiểu |
| Should (thiết kế điểm mở rộng) | US-02, US-05 (trong ứng dụng), US-07, US-08 | Cần để vận hành và xử lý ngoại lệ |
| Chỉ ghi nhận | US-09…US-12 | Phụ thuộc vai trò/kênh chưa có |
| AC | AC-01.1–01.6, AC-06.1–06.8, AC-03.1–03.8 | — |
| Business Rules | BR-02, BR-03, BR-05…BR-12; PR-01…PR-04 (đề xuất) | — |
| Open Question ảnh hưởng thiết kế | Q1, Q2, Q3, Q5, Q6, Q7, Q8, Q10, Q11, Q13, Q14, Q15, Q16, Q18 | — |

### 1.2 Sự thật về hệ thống hiện tại (đã kiểm trong code)

| Thành phần | Hành vi hiện tại | Ý nghĩa với tính năng mới |
| --- | --- | --- |
| `appointmentService.bookAppointment` | Transaction; `slots ... FOR UPDATE`; kiểm `available`; slot `booked`; insert appointment | Điểm chặn đặt trực tiếp slot đang được giữ |
| `appointmentService.cancelAppointment` | Transaction; khóa appointment; kiểm sở hữu; `cancelled`; slot `available` | Nguồn slot trống #1 |
| `slotService.updateSlot` | **Không transaction**; kiểm `countActiveBySlot` rồi mới ghi | Nguồn slot trống #2 (mở lại); có race |
| `slotService.createSlot` | Tạo slot `available` | Nguồn slot trống #3 |
| `slotRepository.listAvailable`, `listAvailableByDoctor` | Lọc chỉ bằng `s.status = 'available'` | Sẽ hiển thị cả slot đang giữ cho offer |
| `doctorRepository.searchDoctors` | Đếm `availableSlots` bằng `status = 'available'` | Đếm sai khi có offer mở |
| Frontend `api.js` | Hiển thị `payload.error` bằng toast | Lỗi mới phải có thông điệp tiếng Việt rõ |
| Partial unique index `one_active_appointment_per_slot` | Lưới an toàn cuối; vi phạm trả **500** (ADR-004 tự nêu) | Cần ánh xạ mã `23505` → 409 |
| ADR-004 | Yêu cầu khóa nhiều slot theo **id tăng dần** khi có luồng đổi lịch | Áp dụng cho luồng chấp nhận offer |
| ADR-006 | Mỗi tầng chỉ gọi tầng ngay dưới; chỉ service mở transaction | Service gọi service cần ghi ngoại lệ |
| `migrate.js` | `CREATE ... IF NOT EXISTS` mỗi lần khởi động | Thêm bảng theo cùng kiểu |
| `seed.js` `resetData` | `TRUNCATE ... CASCADE` 6 bảng | Bảng mới có FK tới các bảng này sẽ bị dọn theo |
| `regression-core.test.js` | Cấm thêm test tính năng mới vào file này; chạy `node --test` với DB thật | Test mới đặt ở file riêng; regression phải còn xanh |
| `server.js` | `start()` chỉ chạy khi `require.main === module`; test import `app` | Tác vụ nền phải khởi động trong `start()` |
| Routes | Không có API liệt kê bệnh nhân | Nhân viên chưa chọn được bệnh nhân để đăng ký hộ |
| `prod.md` §3 | Ngoài phạm vi: SMS/email, audit log pháp lý, tích hợp ngoài, observability phức tạp, thuật toán tối ưu nâng cao | Giới hạn mức thiết kế MVP |

## 2. Impact Analysis Matrix

| # | Requirement / AC / BR | Module / Component | Loại | API / Data liên quan | Mức độ |
| --- | --- | --- | --- | --- | --- |
| I-01 | US-01 / AC-01.1–01.5 | Danh sách chờ | **New** | Bảng `waitlist_entries`; `POST /waitlist` | High |
| I-02 | AC-01.6, BR-12 | `demoAuth`, `requireRole` | **Reuse** | — | Low |
| I-03 | US-06 / AC-06.1, BR-08 | `cancelAppointment` | **Extend** | Kích hoạt ghép trong cùng transaction; response không đổi | High |
| I-04 | AC-06.6, BR-03, BR-07 | `bookAppointment` | **Extend** | 409 mới khi slot đang giữ | High |
| I-05 | AC-06.1–06.3, 06.7, 06.8 | Bộ ghép (matcher) | **New** | Đọc `waitlist_entries`, `appointments`, `slots` | High |
| I-06 | US-03, US-06 | Offer | **New** | Bảng `slot_offers` | High |
| I-07 | US-03 / AC-03.1–03.8; BR-05, BR-06 | Chấp nhận offer | **New** (reuse repository) | `POST /offers/:id/accept` | High |
| I-08 | US-04 / AC-03.3, AC-06.4 | Từ chối offer | **New** | `POST /offers/:id/decline` | Medium |
| I-09 | AC-06.5, AC-03.4; Q5 | Xử lý hết hạn | **New** (chưa có hạ tầng hẹn giờ) | Sweeper trong tiến trình | High |
| I-10 | US-05 / Q10 | Thông báo trong ứng dụng | **New** | Bảng `notifications` | Medium |
| I-11 | AC-06.6 (gián tiếp), UX | `slotRepository.listAvailable`, `listAvailableByDoctor`, `doctorRepository.searchDoctors` | **Extend** | Loại slot có offer mở khỏi danh sách và số đếm | High |
| I-12 | Q13 | `slotService.createSlot` | **Extend** | Slot mới kích hoạt ghép | Medium |
| I-13 | BR-11, Q18 | `slotService.updateSlot` | **Extend** | Bọc transaction + khóa slot; mở lại → ghép; chặn → hủy offer mở; đổi giờ khi có offer → 409 (**Cần xác nhận**) | Medium |
| I-14 | US-01 / AC-01.1 | Ghép ngay khi đăng ký chờ | **New** | Nếu đã có slot trống phù hợp, offer được tạo ngay (**Cần xác nhận** so với phương án từ chối đăng ký) | High |
| I-15 | BR-02 / R-01 | Kiểm trùng giờ của bệnh nhân | **New** (truy vấn) | Dùng trong matcher và accept | High |
| I-16 | US-08 / Q11, Q16 | Danh sách bệnh nhân cho nhân viên | **New** | `GET /patients` (staff) | Low (giai đoạn Should) |
| I-17 | ADR-004 | Error handler `server.js` | **Extend** | `23505` → 409 thay vì 500 | Low |
| I-18 | US-02, US-07 | Xem/hủy mục chờ; nhân viên xem | **New** | `GET /my-waitlist`, `GET /waitlist`, `GET /offers` | Low |
| I-19 | US-01…05, 07, 08 | Frontend `patient.js`, `staff.js`, `index.html` | **Extend** | Màn chờ, offer, thông báo | Medium |
| I-20 | Hạ tầng | `migrate.js`, `server.js` | **Extend** | Bảng mới additive; sweeper trong `start()` | Low |
| I-21 | US-10 / BR-04 | Thông báo bác sĩ | **Ngoài MVP** | Bác sĩ không đăng nhập (Q12) | — |

## 3. Tóm tắt

- **Reuse nguyên trạng:** auth demo, `requireRole`, pool/transaction, `httpError`, `validate`, `appointmentRepository.create/updateStatus/findForUpdate`, `slotRepository.findForUpdate/updateStatus`, unique index cũ.
- **Extend:** `cancelAppointment`, `bookAppointment`, `createSlot`, `updateSlot`, ba truy vấn đọc slot, error handler, `migrate.js`, `server.js`, frontend.
- **New:** danh sách chờ, matcher, offer, sweeper, thông báo trong ứng dụng.
- **API cũ giữ hợp đồng:** chỉ thêm một lý do 409 và tác dụng phụ; response không đổi.

## 4. Business Flow & Integration Point bị ảnh hưởng

1. **Bốn điểm kích hoạt ghép:** hủy lịch, mở lại slot, tạo slot mới, đăng ký chờ mới. Thiếu bất kỳ điểm nào thì có slot trống hoặc mục chờ bị kẹt.
2. **Hai điểm phải tôn trọng slot đang giữ:** đặt trực tiếp và mọi truy vấn hiển thị slot trống.
3. **Một tích hợp mới:** bộ hẹn giờ cho hết hạn offer.

## 5. Dependency, Constraint, Risk

| ID | Nội dung | Liên quan |
| --- | --- | --- |
| K-01 | Chưa có scheduler; hết hạn cần cơ chế mới | AC-06.5, AC-03.4 |
| K-02 | `slots.status` chỉ có `available`/`booked`; thêm trạng thái mới đụng ADR-003 và mọi truy vấn | AC-06.1, AC-06.6 |
| K-03 | BR-02 chưa được cưỡng chế ở luồng đặt thường | AC-06.2, AC-03.1 |
| K-04 | Chấp nhận offer khóa nhiều dòng → nguy cơ deadlock (ADR-004 đã cảnh báo) | AC-03.1, AC-03.7 |
| K-05 | Docker Compose chỉ có một container app; chạy nhiều bản là rủi ro tương lai | AC-06.5 |
| K-06 | Auth demo giả mạo được (ADR-002) | Mọi US |
| K-07 | Slot là `date`+`time` không múi giờ; so với `now()` cần múi giờ bệnh viện (**Cần xác nhận**) | AC-06.8, Q14 |
| K-08 | PRD loại audit log pháp lý và kênh ngoài khỏi phạm vi | US-05, US-12 |

## 6. Human Checkpoint

- [ ] Bốn điểm kích hoạt ghép đã đủ?
- [ ] I-14: ghép ngay khi đăng ký chờ, hay từ chối đăng ký khi đã có slot trống?
- [ ] I-11, I-13: chấp nhận sửa truy vấn đọc và luồng quản lý slot đang chạy?
- [ ] Q cần chốt trước Bước 2: **Q5, Q8, Q3**
