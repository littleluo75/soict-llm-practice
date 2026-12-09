# development-handoff.md — Bước 5: Development Quality Gate

## 1. Coding task đã thực hiện

**T01 + T02 + T03:** Nền dữ liệu waitlist và Đăng ký danh sách chờ (US-01, US-02), trên `Repos/MedBook-Case-Study-Base` (working tree, chưa commit/push).

## 2. Thành phần chính đã thay đổi

- **DB:** `src/db/migrate.js` thêm 3 bảng `waitlist_entries`, `slot_offers`, `notifications` và 6 index.
- **Repository:** `waitlistRepository`, `offerRepository`, `notificationRepository` (mới); `doctorRepository.findById` (mở rộng).
- **Service / Route / Middleware:** `waitlistService`, `waitlist.routes` (`POST /api/waitlist`, `GET /api/my-waitlist`, `POST /api/waitlist/:id/cancel`), `requireWaitlistEnabled`.
- **`server.js`:** gắn route; lỗi `23505` → 409.
- **Cấu hình / tài liệu:** `.env.example`, `docker-compose.yml`, `README.md`, `doc/data-model.md`.
- **Test:** `tests/waitlist.unit.test.js`, `tests/waitlist-data.test.js`, `tests/waitlist.test.js`, `tests/helpers/testServer.js`.

## 3. Đánh giá theo tiêu chí

| Tiêu chí | Đánh giá (AI) | Bằng chứng |
|---|---|---|
| Coding task thực hiện đúng phạm vi | **Đạt** | `coding-log.md` §2 & §5: không đụng API cũ, UI hay engine ghép. AC-01.7 được ghi rõ là để T04 |
| BR & AC liên quan đã hiện thực | **Đạt** | AC-01.1–01.6, US-02, BR-12, SR-02, SR-04 (`coding-log.md` §3). Mỗi AC có test (`unit-test-report.md` §2) |
| Unit tests đã chạy và đạt | **Đạt** | `npm test` 93/93 (46 test mới + 47 regression); lint sạch; migrate + seed OK; mutation `lockPatient` bị bắt |
| Code Review hoàn thành | **Đạt** | `review-report.md`: 9 mục, RV-01 (Major) đã sửa và chạy lại test |
| Không còn Critical Issue | **Đạt** | Không có Critical. Major duy nhất (RV-01) đã xử lý |
| Hạn chế, giả định, rủi ro đã ghi nhận | **Đạt** | A1–A6 (`development-context.md` §9), RV-02/03/04/07/08 |
| Build & chạy theo `doc/cicd.md` | **Đạt** | Lint → migrate → seed → test; `docker compose up --build` → `/health` 200, smoke API waitlist đúng |

## 4. Known Issues & rủi ro QA cần biết

1. `WAITLIST_ENABLED` mặc định **tắt**. Khi tắt, API waitlist trả 404. Docker compose demo đã bật sẵn.
2. Response đăng ký luôn có `offer: null` (AC-01.7 chưa làm). Rút mục `offered` không ghép slot cho người kế tiếp (T04).
3. Chưa có UI. QA kiểm thử qua API (curl/Postman), header `X-Demo-User-Id`.
4. Giả định chưa chốt: trùng theo bác sĩ (A1); chặn `dateFrom` < hôm nay theo ngày của DB (A2); lỗi khi liên kết lịch hiện có (A3); không giới hạn độ dài khoảng ngày (A4/RV-03); N = 3 (A5).
5. Giờ `createdAt` theo múi giờ của DB (UTC trong container) — vấn đề có sẵn (RV-08).

## 5. Kết luận của AI

**PASS – Ready for QA** (với phạm vi T01–T03). Điều kiện kèm theo: nhóm xác nhận A1–A6 trước khi QA viết test case nghiệm thu, vì A3 và A4 ảnh hưởng tới expected result.

## 6. Quyết định cuối cùng của Human

- [ ] PASS – Ready for QA
- [ ] FAIL – Return to Development

Lý do / ghi chú của nhóm: ____________________

## 7. Tóm tắt trình bày 5 phút (Deliverables)

- **Task:** feature được phân rã thành 10 task (T01–T10, `task-plan.md`). Nhóm chọn T01–T03: nền dữ liệu và đăng ký/xem/rút danh sách chờ.
- **Implementation:** 6 file mới trong `src/`, 4 file mở rộng (`migrate.js`, `doctorRepository.js`, `server.js`, cấu hình), 3 file test mới. Tái sử dụng auth, khuôn transaction và repository lịch hẹn.
- **Chất lượng:** 93/93 test, lint sạch, Docker build/run OK; review tìm ra 1 Major (RV-01) và đã sửa.
- **Human-in-the-loop:** 6 giả định chờ chốt; RV-05 bị từ chối; RV-03/RV-04 hoãn chờ quyết định nghiệp vụ.
