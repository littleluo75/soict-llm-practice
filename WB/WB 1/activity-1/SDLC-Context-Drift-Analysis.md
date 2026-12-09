# WB 1 – Activity 1: Phân Tích Quy Trình SDLC Hiện Tại & Các Điểm Đứt Gãy Thông Tin

**Case Study:** Hệ thống MedBook — *Quản lý linh hoạt việc thay đổi lịch khám và danh sách chờ (Dynamic Appointment Rescheduling & Waiting List Management)*
**Bối cảnh:** Quy trình SDLC truyền thống (BA → Architect → Developer → Tester → Tech Lead), mỗi vai trò dùng một AI Assistant riêng không chia sẻ ngữ cảnh.

---

## Bước 1: Chọn 3 thông tin quan trọng nhất khi chuyển giao cho AI ở phase tiếp theo

### 1) Requirement → Design
**3 thông tin quan trọng nhất:**
1. **Functional requirements** — Xác định rõ hệ thống phải làm gì (đưa vào danh sách chờ, chọn ứng viên, gửi/nhận đề xuất, xử lý từ chối/hết hạn), là đầu vào trực tiếp để Architect chia component và thiết kế API.
2. **Business rules** — Các ràng buộc nghiệp vụ cốt lõi (xếp hạng ưu tiên + FIFO, thời hạn phản hồi TTL, không đặt trùng giờ, 1 offer pending/slot) quyết định cấu trúc Database Schema, transaction lock và luồng xử lý đồng thời.
3. **Business constraints** — Giới hạn thực tế của hệ thống hiện tại (ví dụ: không có SMS/Email chỉ dùng in-app, giữ nguyên API/test cũ, không thêm role Doctor/Admin) giúp Architect tránh đề xuất giải pháp vượt phạm vi hoặc không khả thi.

### 2) Design → Development
**3 thông tin quan trọng nhất:**
1. **API Contracts** — Hợp đồng endpoint (method, path, role, payload, status code 200/201/403/404/409) giúp AI sinh đúng route, validation và response format mà không tự suy diễn.
2. **Database Schema** — Cấu trúc bảng, kiểu dữ liệu, khóa ngoại, check constraint và unique index giúp AI viết SQL/migration chính xác và tránh lỗi tên cột hoặc sai ràng buộc toàn vẹn.
3. **Design Constraints** — Ràng buộc kỹ thuật (kiến trúc phân lớp `route → service → repository`, SQL thuần tham số hóa, không thêm runtime dependency, dùng `SELECT FOR UPDATE`) giúp AI sinh code hòa hợp với codebase hiện có.

### 3) Development → Testing
**3 thông tin quan trọng nhất:**
1. **Source code** — Hành vi thực tế đã cài đặt (logic service, điều kiện rẽ nhánh, mã lỗi trả về) để AI thiết kế test case sát với implementation và phát hiện lỗ hổng logic.
2. **Known Limitations** — Các giới hạn, phần chưa hoàn thiện hoặc điểm phụ thuộc (ví dụ: chưa nối `offerEngine` hoặc chưa có môi trường DB thật) giúp Tester biết phạm vi kiểm thử hợp lệ và không báo lỗi nhầm.
3. **Configuration** — Các biến cấu hình và tham số vận hành (ví dụ: `OFFER_TTL_MINUTES`, lead time tối thiểu 30 phút, chu kỳ sweeper 30s, tài khoản/role seed) để AI/Tester thiết lập đúng test data và điều kiện biên.

---

## Bước 2: Phân tích tình huống thiếu thông tin

1. **Developer cần thông tin nào nhất? Điều gì xảy ra với kết quả từ AI nếu thiếu?**
   - **Cần nhất:** **API Contracts + Database Schema + Business Rules** (cụ thể hóa thành *Design Constraints*).
   - **Hệ quả nếu thiếu:** AI sẽ "tự bịa" (hallucinate) tên bảng/cột (ví dụ `full_name` thay vì `name`), tự nghĩ status code khác chuẩn hệ thống, bỏ sót transaction lock gây race condition khi 2 bệnh nhân cùng accept 1 slot, hoặc thêm thư viện ngoài phá vỡ kiến trúc hiện tại.
2. **Tester cần thông tin nào nhất? Điều gì xảy ra nếu không có hoặc không đủ?**
   - **Cần nhất:** **Acceptance Criteria + Business Rules** (kèm **API Contracts / Known Limitations**).
   - **Hệ quả nếu thiếu:** Tester và AI chỉ kiểm thử được happy path dựa trên code có sẵn, bỏ sót các edge case quan trọng (trùng giờ khám, hết hạn TTL, quyền sở hữu dữ liệu `403`, xung đột `409`) — dẫn đến "test pass nhưng sai nghiệp vụ".
3. **Architect cần thông tin nào nhất? Điều gì xảy ra nếu không có hoặc không đủ?**
   - **Cần nhất:** **Business Rules + Business Constraints** (kèm **Functional Requirements**).
   - **Hệ quả nếu thiếu:** Architect dễ thiết kế thừa hoặc sai hướng (ví dụ: đề xuất Redis/RabbitMQ hoặc SMS Gateway trong khi hệ thống giới hạn không thêm dependency và chỉ thông báo in-app), hoặc thiết kế thiếu cơ chế chống race condition cho slot trống.

---

## Bước 3: Thống nhất 03 thông tin quan trọng nhất cần duy trì xuyên suốt SDLC

| Thứ hạng | Thông tin | Vì sao |
|---|---|---|
| **1** | **Business Rules (Quy tắc nghiệp vụ)** | Là "xương sống" bất biến từ BA → Architect → Dev → Tester. Nếu mất hoặc hiểu sai Business Rules, mọi phase sau đều sai dù code chạy không lỗi kỹ thuật. |
| **2** | **Acceptance Criteria (Tiêu chí nghiệm thu)** | Chuyển hóa yêu cầu mơ hồ thành hành vi kiểm chứng được (`Given–When–Then`), giúp Dev code đúng phạm vi và Tester/AI có chuẩn chung để đánh giá đạt/không đạt. |
| **3** | **Design & Business Constraints (Ràng buộc hệ thống & kiến trúc)** | Giữ cho giải pháp khả thi, nhất quán với codebase hiện hữu và ngăn AI tự ý thêm công nghệ, thay đổi schema hoặc phá vỡ tính năng cũ. |

---

## Bước 4: Thảo luận nhóm

- **Câu hỏi 1 — Phase nào tạo ra nhiều thông tin quan trọng nhất? Tại sao?**
  - **Requirement Analysis**, vì đây là nơi định hình bài toán, phạm vi, Business Rules, Acceptance Criteria và các ràng buộc nghiệp vụ. Sai sót hoặc thiếu sót ở phase này sẽ lan truyền (amplify) sang toàn bộ Design, Development và Testing.
- **Câu hỏi 2 — Thông tin nào dễ bị mất nhất khi chuyển giao giữa các phase?**
  - **Ngữ cảnh ngầm định (tacit knowledge), lý do của quyết định (rationale), các ngoại lệ/edge cases trong Business Rules và Constraints**. Chúng thường nằm trong cuộc trao đổi miệng hoặc ghi chú rời rạc, không được chuẩn hóa vào tài liệu chuyển giao.
- **Câu hỏi 3 — Nguyên nhân lớn nhất khiến các nhóm phát triển phải rework là gì?**
  - **Context Drift (trôi/mất ngữ cảnh) và hiểu sai Business Rules giữa các vai trò**: Architect thiết kế khác kỳ vọng BA, Developer code theo giả định riêng của AI, đến lúc Testing/Review mới phát hiện lệch yêu cầu ban đầu.
- **Câu hỏi 4 — Khi mỗi phase dùng 1 AI Assistant khác nhau, AI nào gặp khó khăn nhất? Tại sao?**
  - **AI ở phase Development và Testing** gặp khó khăn nhất (đặc biệt là **Testing/QA AI** nếu xét cuối chuỗi), vì nó nằm ở cuối dòng chảy: mọi thông tin bị rơi rớt từ Requirement → Design → Development đều dồn về đây. AI không có "trí nhớ" về lý do nghiệp vụ hay các quyết định kiến trúc trước đó, dẫn đến sinh code/test lệch mục tiêu hoặc phải hỏi lại từ đầu.

---

## Deliverable: Tóm tắt 1 Slide (5 phút trình bày)

> **Slide: SDLC Context Drift & 3 Thông Tin Sống Còn (MedBook Waitlist)**
> - **Vấn đề hiện tại:** Mỗi vai trò dùng AI riêng lẻ, không chia sẻ ngữ cảnh → xảy ra *Context Drift* tại các điểm bàn giao (BA → Architect → Dev → QA).
> - **Lựa chọn chuyển giao tối ưu (Top 3 theo chặng):**
>   - *Req → Design:* Functional Requirements, Business Rules, Business Constraints.
>   - *Design → Dev:* API Contracts, Database Schema, Design Constraints.
>   - *Dev → Test:* Source Code, Known Limitations, Configuration.
> - **Top 3 thông tin phải duy trì xuyên suốt SDLC:** **(1) Business Rules**, **(2) Acceptance Criteria**, **(3) Design & Business Constraints**.
> - **Bài học cốt lõi:** Phase Requirement Analysis tạo nhiều giá trị nền tảng nhất; AI ở cuối chuỗi (Dev/Test) chịu thiệt hại nặng nhất nếu không có **Single Source of Truth (AI-Ready Specification)** xuyên suốt.
