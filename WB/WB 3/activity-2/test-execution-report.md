# test-execution-report.md — Bước 2: Test Design & Execution

> Loại kiểm thử đã chọn (theo `qa-context.md` §7): **API Testing** và **Integration Testing**, cộng smoke trên môi trường Docker.
> Expected result lấy từ `doc/waitlist-api.md`, AC-01.x, US-02, **không lấy từ code**. Một test fail nghĩa là có defect.

## 1. Test source code

| File | Nội dung | Số test |
| --- | --- | --- |
| `tests/qa/waitlist-api.qa.test.js` | API Testing: hợp đồng, biên, validation, phân quyền, cờ tính năng | 16 |
| `tests/qa/waitlist-integration.qa.test.js` | Integration: luồng E2E mức API, tích hợp lịch hẹn, đồng thời, constraint DB, migration, regression | 12 |

Lệnh chạy (bộ QA nằm ngoài glob `tests/*.test.js` của `npm test`):

```bash
docker exec medbook-base-db-1 createdb -U medbook medbook_qa      # DB QA riêng, một lần
DATABASE_URL=postgres://medbook:medbook@localhost:55434/medbook_qa node --test --test-concurrency=1 tests/qa/*.test.js
DATABASE_URL=postgres://medbook:medbook@localhost:55434/medbook_qa npm test    # regression
```

## 2. Môi trường

| Mục | Giá trị |
| --- | --- |
| Ngày chạy | 2026-12-02 |
| Node | v26.4.0 |
| DB | PostgreSQL 16 (container `medbook-base-db-1`, cổng 55434), database `medbook_qa` tạo riêng cho QA |
| App (smoke) | container `medbook-base-app-1`, `http://localhost:4300`, `WAITLIST_ENABLED=true` |
| Dữ liệu | Seed chuẩn (`src/db/seed.js`), reset trước mỗi test |

## 3. Test scenarios và kết quả

### 3.1 API Testing — `waitlist-api.qa.test.js`

| ID | Mục tiêu | AC / BR | Test data / precondition | Expected | Kết quả |
| --- | --- | --- | --- | --- | --- |
| API-01 | Hợp đồng response khi đăng ký | AC-01.1 | Patient 1, bác sĩ 1, 7 ngày, `in_person`, lịch 1 | 201, đủ trường, `status=waiting`, `offer=null`, `closedAt=null` | ✅ Pass |
| API-02 | Danh sách của tôi: envelope và thứ tự | US-02 | 2 mục (bác sĩ 1 rồi 2) | 200, `data` là mảng, mới nhất trước | ✅ Pass |
| API-03 | Biên độ dài khoảng | A4 | 1 ngày; 7 ngày; 8 ngày | 201; 201; 400 "Khoảng ngày chờ tối đa 7 ngày" | ✅ Pass |
| API-04 | Biên ngày kết thúc | A2 | `dateTo` = hôm nay; = hôm qua | 201; 400 "Ngày kết thúc đã qua" | ✅ Pass |
| API-05 | Ngày có thật | AC-01.4 | 2027-02-29; 2028-02-29 | 400; 201 | ✅ Pass |
| API-06 | `doctorId` có ký tự lạ | AC-01.4 | `doctorId: "1abc"` | 400 "doctorId không hợp lệ", không tạo bản ghi | ❌ **Fail** — thực tế **201** |
| API-07 | `doctorId` thập phân | AC-01.4 | `doctorId: 1.5` | 400, không tạo bản ghi | ❌ **Fail** — thực tế **201** (lưu thành bác sĩ 1) |
| API-08 | `doctorId` vượt int32 | AC-01.4 | `3000000000` | 404/400 | ❌ **Fail** — **500** `value "3000000000" is out of range for type integer` |
| API-09 | `currentAppointmentId` vượt int32 | AC-01.2 | `99999999999` | 404/400 | ❌ **Fail** — **500**, lộ thông điệp lỗi PostgreSQL |
| API-10 | Rút mục với id vượt int32 | US-02 | `/api/waitlist/99999999999/cancel` | 404 "Không tìm thấy mục chờ" | ❌ **Fail** — **500**, lộ thông điệp lỗi PostgreSQL |
| API-11 | Chuỗi kiểu SQL injection | Bảo mật | `dateFrom: "2026-12-01'; drop table …"` | 400, DB không đổi | ✅ Pass |
| API-12 | `type` rỗng | AC-01.4 | `type: ""` | 201, `type = null` | ✅ Pass |
| API-13 | Header auth sai | AC-01.6 | `X-Demo-User-Id: abc` / `999` | 401, không tạo bản ghi | ✅ Pass |
| API-14 | Staff gọi API của patient | AC-01.6 | User 2 (staff) gọi cả 3 endpoint | 403 | ✅ Pass |
| API-15 | Giả mạo `patientId` trong body | Bảo mật / BR-09 | Patient 1 gửi `patientId: 2` | 201, mục thuộc patient 1 | ✅ Pass |
| API-16 | Tắt cờ tính năng | Rollback | `WAITLIST_ENABLED=false` | Cả 3 endpoint 404; bật lại thì dữ liệu còn nguyên | ✅ Pass |

### 3.2 Integration Testing — `waitlist-integration.qa.test.js`

| ID | Mục tiêu | AC / BR | Expected | Kết quả |
| --- | --- | --- | --- | --- |
| INT-01 | Luồng E2E mức API: demo-login → `/doctors` → đăng ký → xem → rút → đăng ký lại | US-01, US-02 | Mỗi bước đúng status; rút xong đăng ký lại được | ✅ Pass |
| INT-02 | Liên kết lịch `confirmed` | AC-01.2 | 201; lịch giữ `confirmed` | ✅ Pass |
| INT-03 | Staff xác nhận lịch đã liên kết | AC-01.2 + luồng confirm | Mục chờ vẫn `waiting`, vẫn liên kết | ✅ Pass |
| INT-04 | Hủy lịch đã liên kết | Luồng cancel | *Quan sát:* mục chờ vẫn `waiting`, vẫn trỏ lịch đã hủy | ✅ Pass (hành vi chưa có trong spec → OQ-QA-01) |
| INT-05 | Hủy lịch làm trống slot khi có người chờ | AC-01.7 / T04 | Không sinh offer; slot về `available` | ✅ Pass (xác nhận known limitation) |
| INT-06 | Đặt trực tiếp slot của bác sĩ đang chờ | Luồng book | 201; mục chờ vẫn `waiting` | ✅ Pass (OQ-QA-02) |
| INT-07 | 10 đăng ký song song, khoảng ngày rời nhau | A5, R1 | Đúng 3 × 201, 7 × 409; DB có 3 bản ghi | ✅ Pass |
| INT-08 | 2 lệnh rút song song cùng mục | US-02 | Một 200, một 409 | ✅ Pass |
| INT-09 | 2 bệnh nhân khác nhau đăng ký song song cùng bác sĩ | AC-01.3 | Cả hai 201 (lock theo bệnh nhân không chặn nhau) | ✅ Pass |
| INT-10 | Ghi thẳng DB một mục trùng khoảng | A1 | PostgreSQL từ chối `23P01` | ✅ Pass |
| INT-11 | Không side effect lên slot/lịch hẹn; `/slots/available` vẫn chạy | Regression | Bảng `slots`, `appointments` không đổi | ✅ Pass |
| INT-12 | Chạy lại migration khi đã có dữ liệu | T01 | Không lỗi, dữ liệu giữ nguyên | ✅ Pass |

### 3.3 Regression, lint và smoke

| Hạng mục | Kết quả |
| --- | --- |
| `npm test` (47 regression lõi + 54 test của Activity 1) trên `medbook_qa` | ✅ **101/101 pass** |
| `npm run lint` | ✅ Sạch |
| Smoke trên Docker (`:4300`): `/health`; `GET /my-waitlist` (patient 1); `POST` khoảng ngày ngược; `POST` bằng staff | ✅ 200 `{ok:true}`; 200 đúng envelope; 400 "Khoảng ngày không hợp lệ"; 403 "Không đủ quyền". Smoke chỉ đọc hoặc gửi request bị từ chối, không ghi dữ liệu demo |

### 3.4 Phát hiện ngoài bộ test — môi trường

Lần chạy `npm test` đầu tiên trỏ vào DB mặc định `localhost:55432`. Cổng này đang do container `medbook-day3-activity1-dev-db-1` (một project khác) chiếm, nên kết quả là **22/101 fail** với lỗi `23502 null value in column "type"`. Bảng `waitlist_entries` ở đó có sẵn từ phiên bản schema cũ (`type NOT NULL`). Vì `migrate.js` dùng `CREATE TABLE IF NOT EXISTS`, schema cũ không được cập nhật. Lỗi đã được tái hiện độc lập trên một DB sạch: tạo schema, đặt `type NOT NULL`, chạy lại migrate, rồi gọi `POST` không có `type` → **500**. Ghi nhận thành DEF-04.

## 4. Tổng hợp

| Bộ | Tổng | Pass | Fail |
| --- | --- | --- | --- |
| API Testing | 16 | 11 | **5** |
| Integration Testing | 12 | 12 | 0 |
| Regression (`npm test`) | 101 | 101 | 0 |
| **Cộng** | **129** | **124** | **5** |

## 5. Defects / hành vi bất thường

| ID | Tóm tắt | Test | Mức (đề xuất) |
| --- | --- | --- | --- |
| DEF-01 | Số nguyên được parse "dễ dãi": `"1abc"` và `1.5` được chấp nhận thành `1` | API-06, API-07 | Medium |
| DEF-02 | Id vượt int32 ở body và path gây 500 thay vì 4xx | API-08, API-09, API-10 | Medium |
| DEF-03 | Response 500 trả nguyên thông điệp lỗi PostgreSQL cho client | API-08–10 | Medium (bảo mật) |
| DEF-04 | Migration không đồng bộ schema đã tồn tại (`IF NOT EXISTS`) → 500 khi DB có schema cũ | §3.4 | Medium (triển khai) |

## 6. Acceptance Criteria đã xác minh

| AC | Trạng thái |
| --- | --- |
| AC-01.1, AC-01.3, AC-01.5, AC-01.6, US-02 | ✅ Đã xác minh, kể cả trong điều kiện đồng thời |
| AC-01.2 | ✅ Hành vi chính đúng; ⚠️ id vượt int32 → 500 (DEF-02) |
| AC-01.4 | ⚠️ Đạt một phần: các ca trong spec đều đúng, nhưng `doctorId` lẫn ký tự hoặc thập phân bị chấp nhận (DEF-01) |
| AC-01.7 | ⛔ Chưa kiểm thử được (T04 chưa làm); chỉ xác nhận `offer: null` |

## 7. Chưa kiểm thử

- UI (chưa có), engine ghép/offer/sweeper/thông báo (T04–T08).
- Tải và hiệu năng: chưa có NFR có số đo cho T01–T03.
- Biên múi giờ A2 trong khung 00:00–07:00 giờ Việt Nam (OQ-QA-03). Cần điều khiển đồng hồ DB, chưa làm.
- Hành vi khi `WAITLIST_MAX_*` cấu hình sai (giá trị âm hoặc chữ): code fallback về mặc định, nhưng chưa có test QA riêng.

<!-- VONG-2 -->

---

# Vòng 2 (08/12/2026): Test Execution cho T04–T09

## V2.1 `tests/qa/offer-flow.qa.test.js` (chạy 3 lần liên tiếp, đều 10/10)

| ID | Mục tiêu | Expected | Kết quả |
|---|---|---|---|
| QA2-01 | E2E: tạo slot → đề xuất → chấp nhận → nhân viên xác nhận | Lịch `confirmed`, mục chờ `fulfilled`, nhân viên có thông báo | ✅ |
| QA2-02 | Accept và decline cùng lúc | Một 200, một 409 | ✅ |
| QA2-03 | 5 accept song song | Một lịch duy nhất | ✅ |
| QA2-04 | Nhân viên chặn slot đúng lúc accept | Dữ liệu nhất quán, không còn offer mở | ✅ |
| QA2-05 | Tạo 3 slot cùng lúc, 1 người chờ | Đúng một offer mở | ✅ |
| QA2-06 | 3 người đăng ký cùng lúc, 1 slot | Đúng một offer | ✅ |
| QA2-07 | Đặt trực tiếp slot đang giữ, song song | Đều 409 | ✅ |
| QA2-08 | Phân quyền offer và thông báo | 401 / 403 | ✅ |
| QA2-09 | Id lạ trên API mới | 404, không 500 | ✅ |
| QA2-10 | Thông báo không chứa dữ liệu y tế | Không có chuyên khoa/triệu chứng | ✅ |

## V2.2 Kiểm lại defect và regression

| Hạng mục | Kết quả |
|---|---|
| DEF-01, 02, 03 (API-06 → API-10) | ✅ Pass |
| DEF-04 (DB có schema cũ) | ✅ Đã kiểm tay: migrate sửa cột `type` |
| Bộ QA vòng 1 (28 test, INT-04 và INT-05 viết lại theo hành vi mới) | ✅ 28/28 |
| `npm test` | ✅ 128/128 |
| Trình duyệt: đăng ký → đề xuất → chấp nhận; sweeper hết hạn chuyển người kế | ✅ |

Chạy bộ QA:

```bash
DATABASE_URL=postgres://medbook:medbook@localhost:55432/medbook_qa node --test --test-concurrency=1 tests/qa/*.test.js
```
