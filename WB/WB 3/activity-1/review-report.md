# review-report.md — Bước 4: AI-Assisted Code Review

> Phạm vi review: diff working tree của T01–T03 (xem `coding-log.md`) cùng 3 file test.
> Nguyên tắc: AI chỉ đề xuất. Cột **Human Decision** ghi *đề xuất của AI*. Nhóm cần xác nhận hoặc đổi lại; ô xác nhận để trống có chủ đích.
> Ưu tiên rủi ro lớn nhất của task: tính đúng khi chạy đồng thời, phân quyền/riêng tư, tuân thủ AC, regression.

## 1. Issue phát hiện

| ID | Vấn đề & vị trí | Mức | Tác động | Đề xuất | Đề xuất xử lý (AI) | Human xác nhận |
|---|---|---|---|---|---|---|
| RV-01 | `waitlistService.cancelWaitlistEntry`: khóa `slot_offers` (`FOR UPDATE`) **trước** khi kiểm tra quyền sở hữu. Một bệnh nhân có thể gọi cancel với id của người khác và giữ khóa offer của họ trong thời gian transaction | Major (Security/Reliability) | Khóa chéo giữa các bệnh nhân. Khi T04/T06 dùng chung khóa này sẽ có tranh chấp không cần thiết | Đọc và kiểm 404/403 trước, không khóa; sau đó mới khóa theo D3 và kiểm lại trạng thái dưới khóa | **Chấp nhận – đã sửa** | □ |
| RV-02 | `registerToWaitlist`: lịch `currentAppointmentId` được kiểm tra ngoài transaction, nên có thể bị hủy ngay sau khi kiểm | Minor | Mục chờ liên kết tới lịch vừa bị hủy | Trường hợp này đã có AC-03.9 xử lý ở T04/T06 (bỏ liên kết khi lịch cũ bị hủy) | Chấp nhận rủi ro, ghi Known Issue | □ |
| RV-03 | Không giới hạn độ dài khoảng ngày (`dateTo` có thể là năm 9999) | Minor | Mục chờ "vĩnh viễn" chiếm suất giới hạn N | Thêm giới hạn, ví dụ 90 ngày, **sau khi** nhóm chốt A4 | Hoãn – cần quyết định nghiệp vụ (A4) | □ |
| RV-04 | Chưa kiểm khoảng chờ có "sớm hơn" lịch hiện có hay không (Q2) | Minor | Có thể đăng ký chờ khoảng ngày sau lịch hiện tại, không có ý nghĩa | Chờ Q2 | Hoãn – Open Question | □ |
| RV-05 | `toInt` dễ dãi: `doctorId: "1abc"` → 1 | Minor | Nhận đầu vào hơi lỏng | Regex chặt | **Từ chối**: giữ nhất quán với `validate.js` và mọi API cũ | □ |
| RV-06 | `server.js`: ánh xạ toàn cục `23505` → 409 làm đổi hành vi những ca trước đây trả 500 | Minor | Mọi API: lỗi trùng trả 409 thay vì 500 | Đúng thiết kế `ApiEventCatalogue.md` (D5). Regression 47/47 vẫn pass | Giữ nguyên | □ |
| RV-07 | `offerRepository` trả `expiresAt` dạng ISO timestamp, trong khi các trường thời gian khác dạng `YYYY-MM-DD HH24:MI` | Minor (Consistency) | Không đồng nhất | Có chủ đích: UI đếm ngược (T09) cần thời điểm chính xác | Giữ nguyên, ghi chú cho T09 | □ |
| RV-08 | `createdAt` hiển thị theo múi giờ của DB (container là UTC) | Minor | Giờ hiển thị lệch +7 | Vấn đề có sẵn của repo (K-07, `appointments.createdAt` cũng vậy) | Ngoài phạm vi | □ |
| RV-09 | Unit test: ca đồng thời "trùng" vẫn pass dù bỏ khóa, vì unique index đã chặn; chỉ ca "giới hạn" bắt được race | Info (Test quality) | — | Đã kiểm bằng mutation: bỏ `lockPatient` → test giới hạn fail 3/3 lần | Đạt | □ |

**Kiểm tra không phát hiện vấn đề:** phân tầng route → service → repository (ADR-006); SQL tham số hóa, không nối chuỗi đầu vào; riêng tư (chỉ dữ liệu của mình, không lộ vị trí hàng chờ); migration không đổi bảng cũ và idempotent; thông điệp lỗi khớp `ApiEventCatalogue.md`; không sửa `regression-core.test.js`.

## 2. Issue đã xử lý

- **RV-01**, `src/services/waitlistService.js` (`cancelWaitlistEntry`): kiểm tra tồn tại/quyền bằng `findDetailedById` trước; trong transaction khóa offer → mục chờ, rồi kiểm lại trạng thái dưới khóa.
- Bổ sung tài liệu kỹ thuật: `README.md` (API + biến môi trường), `doc/data-model.md` §10.

## 3. Chạy lại sau khi sửa

| Lệnh | Kết quả |
|---|---|
| `npm run lint` | Không lỗi |
| `npm run db:migrate && npm run db:seed` | OK |
| `npm test` | **93/93 pass** (regression 47/47) |
| `docker compose up --build` + `curl /health` | 200; smoke API waitlist (201/409/403/200) đúng như mong đợi |

## 4. Issue chưa xử lý / rủi ro còn lại

RV-02, RV-03, RV-04 (chờ quyết định nghiệp vụ hoặc task sau), RV-07, RV-08. Không còn issue Critical.

## 5. Câu hỏi thảo luận (nhóm điền)

- AI phát hiện được vấn đề nào có giá trị nhất? (gợi ý: RV-01) ______
- Có đề xuất nào của AI không phù hợp? Vì sao? (gợi ý: RV-05 bị từ chối vì phá tính nhất quán) ______
- Human đã phải đưa ra những quyết định nào? (A1–A6, RV-03, RV-04) ______
