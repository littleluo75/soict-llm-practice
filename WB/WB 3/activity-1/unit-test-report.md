# unit-test-report.md — Bước 3: AI-Assisted Unit Testing

> Quy ước repo (`doc/regression-testing.md`, `Activity2/TestAndSeedPlan.md`): `node:test`, chạy tuần tự, test tính năng mới đặt ở file riêng, **không sửa** `regression-core.test.js`.
> Nguyên tắc: test hành vi (đầu vào → HTTP status / dữ liệu), không test chi tiết cài đặt.

## 1. Bộ test

| File | Loại | Dependency | Số test |
|---|---|---|---|
| `tests/waitlist.unit.test.js` | Unit thuần: kiểm tra đầu vào, cấu hình giới hạn, cờ tính năng | Không cần DB. `req/res` của middleware là stub tối thiểu | 11 |
| `tests/waitlist-data.test.js` | T01/T02: migration, ràng buộc, repository | PostgreSQL thật (reset seed mỗi test) | 7 |
| `tests/waitlist.test.js` | T03: API HTTP thật | Express (`app.listen(0)`) + PostgreSQL thật | 28 |
| `tests/helpers/testServer.js` | Tiện ích dùng chung (không phải file test) | — | — |

**Mock:** không mock repository hay DB, theo đúng quy ước repo ("Test gọi HTTP thật … không mock"). Trạng thái `offered` (do T04 tạo ra) được **mô phỏng bằng SQL** trong một test.

## 2. Scenario đã kiểm thử ↔ AC/BR

| Scenario | AC / BR | Expected |
|---|---|---|
| Đầu vào hợp lệ được chuẩn hóa; chuỗi số, `type`, `currentAppointmentId`; khoảng 1 ngày | AC-01.1 | Đối tượng chuẩn, field tùy chọn = `null` |
| Thiếu field; `doctorId` sai; `dateTo < dateFrom`; ngày sai định dạng hoặc không có thật (`2030-02-30`); `type` lạ; `currentAppointmentId` sai | AC-01.4 | 400 + thông điệp đúng |
| Giới hạn mặc định 3, đọc từ env, giá trị sai quay về mặc định | AC-01.5, Q15 | 3 / 5 / 3 |
| Cờ tắt → 404; bật → `next()` | Rollback | — |
| Migration chạy lặp không lỗi; tạo đủ 3 bảng; reset seed dọn bảng mới | T01 | — |
| `date_to < date_from` bị DB từ chối (23514); một mục mở cho mỗi (bệnh nhân, bác sĩ); mục đã đóng không chặn | T01, AC-01.3 | — |
| Đếm mục mở, tìm mục mở, chi tiết dạng camelCase, liệt kê theo bệnh nhân | T02 | — |
| Một offer mở mỗi slot và mỗi bệnh nhân (`createOpen` trả `null`, không ném lỗi); offer kết thúc thì đề xuất được tiếp | T02, PR-01, AC-06.7 (nền) | — |
| Thông báo: tạo, lọc chưa đọc, chỉ chủ sở hữu đánh dấu đã đọc | T02, SR-02 | — |
| Đăng ký hợp lệ → 201, `waiting`, có `createdAt`, `offer: null`; xuất hiện trong `my-waitlist` | AC-01.1 | 201 / 200 |
| Liên kết lịch hiện có; lịch giữ `booked` | AC-01.2 | 201 |
| Liên kết lịch người khác / khác bác sĩ / đã hủy / không tồn tại | AC-01.2 (A3) | 403 / 400 / 409 / 404 |
| Đăng ký trùng; **hai request trùng song song**; bệnh nhân khác cùng bác sĩ vẫn được | AC-01.3 | 409, đúng 1 bản ghi |
| Khoảng ngày ngược; ngày đã qua; ngày không có thật; bác sĩ không tồn tại; thiếu field / `type` sai | AC-01.4 | 400 / 404, không tạo bản ghi |
| Mục thứ 4 bị chặn kèm "(3)"; **3 request song song khi đã có 2 mục** → đúng 1 thành công; rút một mục → đăng ký được tiếp | AC-01.5 | 409 |
| Staff gọi API → 403; không header → 401 | AC-01.6, BR-12 | — |
| Chỉ thấy mục chờ của mình | US-02, SR-02 | — |
| Rút mục chờ → `removed` + `closedAt`, sau đó đăng ký lại được; rút lần 2 → 409; rút của người khác → 403 và dữ liệu giữ nguyên; id không tồn tại hoặc không phải số → 404 | US-02 | — |
| Rút mục đang `offered` → offer mở thành `cancelled`, có `resolved_by` và `reason` | US-02, D3 | — |
| `WAITLIST_ENABLED=false` → 404, không tạo bản ghi | Rollback | — |
| Đăng ký không đổi `slots`, luồng đặt lịch cũ vẫn chạy | Non-regression | — |

## 3. Kết quả chạy (local, theo `doc/cicd.md`: lint → migrate → seed → test)

Môi trường: Node v26.4.0, PostgreSQL 16-alpine (container riêng, cổng 55433, DB `medbook_test`), `NODE_ENV=test`, `DEMO_AUTH_ENABLED=true`.

| Lệnh | Kết quả |
|---|---|
| `npm run lint` | Không lỗi |
| `npm run db:migrate && npm run db:seed` | OK |
| `npm test` (toàn bộ) | **93/93 pass** (47 regression + 46 waitlist) |
| `regression-core.test.js` riêng (trước khi sửa code) | 47/47 (baseline) |
| `regression-core.test.js` với `WAITLIST_ENABLED=true` | 47/47 |

**Kiểm chứng chất lượng test (mutation thủ công):** tạm bỏ dòng `lockPatient` trong `registerToWaitlist`. Test "concurrent registrations cannot exceed the limit" **fail 3/3 lần chạy**. Như vậy test bắt được lỗi race thật, không chỉ chạy qua code. Sau đó đã khôi phục code.

## 4. Chưa kiểm thử / khó kiểm thử

- Ranh giới nửa đêm, múi giờ: `current_date` của DB so với ngày người dùng chọn (K-07, chưa chốt múi giờ).
- Lỗi DB giữa transaction (rollback) chỉ được kiểm gián tiếp qua các ca 409. Chưa inject lỗi.
- Ánh xạ `23505` → 409 ở error handler toàn cục: trong luồng hiện tại không tái tạo được, vì service đã bắt lỗi trước.
- AC-01.7 và việc ghép slot sau khi rút mục chờ: thuộc T04.

## 5. Giả định / hạn chế

- Test dùng DB thật và reset dữ liệu trước mỗi test, nên phải chạy tuần tự (`--test-concurrency=1`, có sẵn trong `npm test`).
- Thông điệp lỗi trong AC-01.2 (A3) đang được test như đặc tả; nếu nhóm đổi quyết định thì phải sửa test theo.
