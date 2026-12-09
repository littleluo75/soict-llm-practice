# WB 1 – Activity 2: Thiết Kế Mô Hình Human-AI Collaboration Cho SDLC

**Case Study:** Hệ thống MedBook — *Quản lý linh hoạt việc thay đổi lịch khám và danh sách chờ*

---

## Bước 1: AI nên tham gia ở đâu?

| Hoạt động | AI không nên tham gia | AI hỗ trợ | AI có thể tự động |
|---|---|---|---|
| Phân tích yêu cầu | ☐ | ☑ | ☐ |
| Sinh User Story | ☐ | ☑ | ☐ |
| Đề xuất kiến trúc | ☐ | ☑ | ☐ |
| Sinh API (code/spec từ contract đã chốt) | ☐ | ☑ | ☐ |
| Sinh mã nguồn | ☐ | ☑ | ☐ |
| Sinh Unit Test | ☐ | ☐ | ☑ *(có kiểm tra kết quả)* |
| Code Review | ☐ | ☑ | ☐ |
| Security Review | ☐ | ☑ | ☐ |
| Sinh tài liệu | ☐ | ☐ | ☑ *(Human rà soát nhanh)* |
| Release lên production | ☑ | ☐ | ☐ |

1. **Hoạt động nào AI mang lại nhiều giá trị nhất?**
   - **Sinh mã nguồn, sinh Unit Test và sinh tài liệu kỹ thuật** (khi đã có Specification/Contract rõ ràng): AI giảm mạnh thời gian viết boilerplate, tăng độ bao phủ test case và chuẩn hóa tài liệu nhanh chóng.
2. **Hoạt động nào AI có nhiều rủi ro nhất?**
   - **Release lên production, quyết định kiến trúc/security và thay đổi Business Rules**: Sai sót ở đây gây gián đoạn dịch vụ, lộ dữ liệu bệnh nhân hoặc sai lệch nghiệp vụ y tế nghiêm trọng.

---

## Bước 2: Phân chia trách nhiệm giữa AI và Human (Human-AI Responsibility Matrix)

| Phase | AI responsibility | Human responsibility | Vì sao? |
|---|---|---|---|
| **Requirement Analysis** | Tổng hợp yêu cầu thô, phát hiện điểm mâu thuẫn/thiếu sót, đề xuất User Stories, Acceptance Criteria và nháp Business Rules. | Làm việc với stakeholders, chốt phạm vi MVP, phê duyệt Business Rules và ưu tiên Backlog. | AI không hiểu bối cảnh vận hành thực tế của bệnh viện và không chịu trách nhiệm về giá trị kinh doanh. |
| **Design** | Đề xuất phương án kiến trúc, vẽ sơ đồ luồng, nháp DDL Schema và API Contracts theo ràng buộc có sẵn. | Đánh giá trade-off, chọn phương án cuối cùng, phê duyệt Architecture, Schema và Security Design. | Quyết định kiến trúc ảnh hưởng dài hạn đến hiệu năng, bảo mật và chi phí bảo trì toàn hệ thống. |
| **Development** | Sinh mã nguồn bám sát Development Context, gợi ý refactoring, giải thích code và viết coding log. | Xác nhận ngữ cảnh, kiểm tra giả định, chỉnh sửa logic phức tạp/edge case và quyết định merge code. | AI dễ tạo code thừa hoặc hiểu nhầm chi tiết schema thật nếu không có Developer kiểm soát. |
| **Testing** | Sinh Unit/Integration/API test cases, tạo test data, tổng hợp kết quả chạy test và phân tích nguyên nhân lỗi gợi ý. | Xác nhận phạm vi kiểm thử, đánh giá chất lượng test cases, xác nhận defect và ký duyệt QA Gate. | AI có thể viết test bám implementation thay vì behavior; chỉ Human mới đánh giá được rủi ro phát hành. |
| **Code Review** | Quét code smell, kiểm tra tuân thủ convention/BR, phát hiện lỗ hổng bảo mật phổ biến và đề xuất cải thiện. | Đánh giá mức độ nghiêm trọng thực tế, chấp nhận/từ chối đề xuất của AI và phê duyệt Review. | Tránh false-positive hoặc các sửa đổi làm lệch phạm vi task; Human chịu trách nhiệm chất lượng cuối. |
| **Deployment** | Sinh Release Notes, kiểm tra checklist triển khai, hỗ trợ phân tích log sau phát hành. | Quyết định thời điểm release, phê duyệt triển khai Production, quyết định Rollback hoặc Hotfix. | Triển khai Production tác động trực tiếp đến người dùng thật và an toàn dữ liệu bệnh viện. |

---

## Bước 3: Quyết định nào AI không nên thay thế con người?

### Requirement Engineering
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Làm rõ yêu cầu | ☐ | ☑ | ☐ |
| Sinh user stories | ☐ | ☑ | ☐ |
| Sinh acceptance criteria | ☐ | ☑ | ☐ |
| Ưu tiên trong Backlog | ☐ | ☐ | ☑ |
| Thay đổi business rules | ☐ | ☐ | ☑ |
| Chấp nhận requirement | ☐ | ☐ | ☑ |

### System Design
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Đề xuất kiến trúc | ☐ | ☑ | ☐ |
| Chọn công nghệ | ☐ | ☐ | ☑ |
| Thiết kế API | ☐ | ☑ | ☐ |
| Thiết kế Database | ☐ | ☑ | ☐ |
| Thiết kế Security | ☐ | ☑ | ☐ |
| Phê duyệt Architecture | ☐ | ☐ | ☑ |

### Development
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Sinh mã nguồn | ☐ | ☑ | ☐ |
| Refactoring | ☐ | ☑ | ☐ |
| Sinh tài liệu kĩ thuật | ☑ | ☐ | ☐ |
| Chỉnh sửa code hiện có | ☐ | ☑ | ☐ |
| Merge Pull request | ☐ | ☐ | ☑ |
| Commit trực tiếp vào main branch | ☐ | ☐ | ☑ |

### Testing & Quality Assurance
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Sinh test cases | ☐ | ☑ | ☐ |
| Sinh test data | ☑ | ☐ | ☐ |
| Phát hiện bug | ☐ | ☑ | ☐ |
| Đóng bug | ☐ | ☐ | ☑ |
| Đánh giá Test Coverage | ☐ | ☑ | ☐ |
| Quyết định approve phiên bản | ☐ | ☐ | ☑ |

### Code Review & Security
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Phát hiện code smell | ☐ | ☑ | ☐ |
| Đề xuất Refactoring | ☐ | ☑ | ☐ |
| Phát hiện Security Vulnerability | ☐ | ☑ | ☐ |
| Chấp nhận Security Risk | ☐ | ☐ | ☑ |
| Phê duyệt Code Review | ☐ | ☐ | ☑ |

### Deployment & Operations
| Quyết định | AI có thể quyết định | AI chỉ đề xuất | Human quyết định |
|---|---|---|---|
| Sinh Release Note | ☑ | ☐ | ☐ |
| Đề xuất thời điểm Release | ☐ | ☑ | ☐ |
| Triển khai Production | ☐ | ☐ | ☑ |
| Rollback phiên bản | ☐ | ☐ | ☑ |
| Xử lý Incident | ☐ | ☑ | ☐ |
| Phê duyệt Hotfix | ☐ | ☐ | ☑ |

### Câu hỏi thảo luận:
- **Q1:**
  - *Phase AI có thể tự động hóa nhiều nhất:* **Development (sinh code/tài liệu lặp lại) và Testing (sinh unit test/test data)** khi đã có đặc tả chuẩn.
  - *Phase cần sự tham gia của con người nhiều nhất:* **Requirement Analysis và Deployment/Operations**, vì đòi hỏi thấu hiểu nghiệp vụ, thương lượng với stakeholders và chịu trách nhiệm pháp lý/vận hành trên hệ thống thật.
- **Q2 — Ranking 3 quyết định quan trọng nhất luôn phải do con người chịu trách nhiệm:**
  1. **Thay đổi Business Rules & Chấp nhận Requirement:** Quyết định sai ở gốc sẽ kéo toàn bộ hệ thống đi lệch mục tiêu nghiệp vụ bệnh viện.
  2. **Triển khai Production & Phê duyệt Hotfix/Rollback:** Liên quan trực tiếp đến tính sẵn sàng của hệ thống khám chữa bệnh và an toàn dữ liệu bệnh nhân.
  3. **Chấp nhận Security Risk & Phê duyệt Architecture:** Ảnh hưởng đến bảo mật thông tin y tế (PII/PHI) và tính bền vững lâu dài của hệ thống.

---

## Bước 4: Phân biệt HITL và HOTL

### 4.1 Xác định mô hình phù hợp

| Tình huống | Human in the loop (HITL) | Human on the loop (HOTL) |
|---|---|---|
| AI sinh user story, BA kiểm tra trước khi sử dụng | ☑ | ☐ |
| AI sinh Acceptance criteria, BA phê duyệt | ☑ | ☐ |
| AI đề xuất kiến trúc, Architect phê duyệt | ☑ | ☐ |
| AI sinh mã nguồn, Developer review trước khi merge | ☑ | ☐ |
| AI review Pull request, Developer chỉ kiểm tra các cảnh báo | ☐ | ☑ |
| AI sinh unit test, developer chỉ xem khi test thất bại | ☐ | ☑ |
| AI tự động sinh tài liệu kỹ thuật | ☐ | ☑ |
| AI tự động deploy Production | ☑ *(hoặc không cho AI tự deploy)* | ☐ |
| AI tự động rollback khi phát hiện lỗi | ☐ | ☑ *(nếu có ngưỡng/giám sát chặt)* |

### 4.2 Điều gì quyết định mức độ tự động hóa (từ HITL → HOTL)?

**Các tiêu chí được chọn:**
- ☑ AI có độ chính xác cao và ổn định
- ☑ AI có confidence score rõ ràng
- ☑ AI có khả năng giải thích kết quả
- ☑ Có cơ chế Audit Log
- ☑ Có khả năng Rollback khi xảy ra lỗi
- ☐ Có dữ liệu lịch sử đủ lớn
- ☑ Cơ chế Human Feedback liên tục
- ☑ Có quy trình kiểm soát chất lượng
- ☑ Quyết định có mức độ rủi ro thấp
- ☑ Quyết định dễ khôi phục nếu sai

**3 tiêu chí quan trọng nhất:**
1. **Quyết định có mức độ rủi ro thấp & dễ khôi phục nếu sai** (giới hạn bán kính thiệt hại nếu AI sai).
2. **Có khả năng Rollback khi xảy ra lỗi & Audit Log đầy đủ** (truy vết và khôi phục trạng thái an toàn ngay lập tức).
3. **AI có độ chính xác cao, ổn định và quy trình kiểm soát chất lượng (CI/CD, automated tests)** để chặn lỗi trước khi lan rộng.

---

## Deliverable: Tóm tắt 1 Slide

1. **Human-AI Responsibility Matrix:** AI làm *nháp, gợi ý, kiểm tra nhanh, sinh test/tài liệu*; Human làm *chốt nghiệp vụ, phê duyệt kiến trúc, review cuối và quyết định release*.
2. **3 quyết định quan trọng luôn phải do Human quyết định:** (1) Thay đổi Business Rules & Chấp nhận Requirement, (2) Triển khai Production / Rollback / Hotfix, (3) Chấp nhận Security Risk & Phê duyệt Architecture.
3. **3 hoạt động luôn cần Human-in-the-loop:** (1) Phê duyệt User Story & Acceptance Criteria, (2) Phê duyệt Kiến trúc & Security Design, (3) Review & Merge mã nguồn vào nhánh chính.
4. **3 hoạt động có thể chuyển sang Human-on-the-loop:** (1) Sinh tài liệu kỹ thuật & Release Notes, (2) Sinh và chạy Unit Test (Human xem khi fail), (3) Quét cảnh báo sơ bộ trên Pull Request.
5. **AI Governance Principles:**
   - **AI chỉ được phép tự động quyết định khi** nhiệm vụ có mức độ rủi ro thấp, nằm trong phạm vi chuẩn đã duyệt, dễ khôi phục/rollback và có cơ chế kiểm chứng tự động.
   - **Các quyết định liên quan đến nghiệp vụ phải** do Product/BA (Human) xác nhận và phê duyệt trước khi chuyển sang thiết kế hoặc cài đặt.
   - **Các quyết định liên quan đến kiến trúc, chất lượng và an toàn phải** trải qua cổng kiểm soát của Architect/Tech Lead/QA (Human) và không được tự động bỏ qua.
   - **Mọi quyết định do AI thực hiện cần** được ghi nhận vết (audit log/coding log), có thể giải thích căn cứ và truy vết ngược về Requirement/Business Rule gốc.
   - **Trong trường hợp AI và con người có kết quả khác nhau,** quyết định cuối cùng thuộc về con người (Human-in-command), kèm ghi nhận lý do để cải thiện ngữ cảnh cho các lần sau.
