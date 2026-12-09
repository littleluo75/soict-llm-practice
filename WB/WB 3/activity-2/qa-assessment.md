# qa-assessment.md — Bước 4: QA Assessment

> Đầu vào: `qa-context.md`, `test-execution-report.md`, `test-analysis-report.md`, `development-handoff.md`.

## 1. QA Summary

Phạm vi đánh giá là **T01–T03** của feature waitlist (US-01, US-02), tức nền dữ liệu và 3 API đăng ký/xem/rút mục chờ.
Nhóm đã chạy **API Testing** (16 test), **Integration Testing** (12 test), **regression** (101 test) và smoke trên Docker. Kết quả: **124/129 pass**. 5 test fail quy về 4 defect, tất cả ở mức **Medium**, không có Critical/High.

## 2. Test Coverage Summary

| Loại | Phạm vi đã phủ | Kết quả |
| --- | --- | --- |
| API Testing | Hợp đồng response, biên A2/A4, ngày có thật, validation, phân quyền, giả mạo `patientId`, cờ tính năng | 11/16 (5 fail → DEF-01, DEF-02, DEF-03) |
| Integration Testing | Luồng E2E mức API, tích hợp confirm/cancel/book, đồng thời (10 request song song, rút song song, 2 bệnh nhân), exclusion constraint, migration chạy lại, không side effect | 12/12 |
| Regression | 47 test lõi + 54 test của dev | 101/101 |
| Smoke trên Docker | health, đọc danh sách, request bị từ chối | Đạt |
| Môi trường | Chạy trên DB có schema cũ | DEF-04 |

## 3. Acceptance Criteria Verification

| AC / BR | Đã xác minh? | Bằng chứng | Rủi ro / hạn chế còn lại |
| --- | --- | --- | --- |
| AC-01.1 Đăng ký thành công | ✅ | API-01, INT-01 | — |
| AC-01.2 Liên kết lịch hiện có | ✅ (một phần biên) | INT-02, INT-03; unit 403/400/409/404 | Id vượt int32 → 500 (DEF-02); OQ-QA-01 |
| AC-01.3 / A1 Chống trùng | ✅ | INT-09, INT-10; unit test giao nhau/chạm biên | — |
| AC-01.4 Dữ liệu sai | ⚠️ Một phần | API-03/04/05/11/12 đúng | `"1abc"`, `1.5` bị chấp nhận (DEF-01) |
| AC-01.5 / A5 Giới hạn 3 mục | ✅ | INT-07 (10 request song song → đúng 3) | — |
| AC-01.6 Phân quyền | ✅ | API-13, API-14, API-15 | Header `1abc` được hiểu là user 1 (DEF-01, có sẵn từ base) |
| US-02 Xem / rút mục chờ | ✅ | API-02, INT-01, INT-08 | Id path vượt int32 → 500 (DEF-02) |
| A2, A4 | ✅ | API-03, API-04 | Biên múi giờ chưa test (OQ-QA-03) |
| Cờ tính năng / rollback | ✅ | API-16 | Không che được DEF-04 |
| AC-01.7 Offer ngay | ⛔ Chưa kiểm thử | INT-05 xác nhận chưa có | Phụ thuộc T04 |

## 4. Remaining Risks

1. **DEF-03:** lộ thông điệp lỗi DB. Không chặn bước tiếp theo trong môi trường demo, nhưng phải sửa trước khi có dữ liệu thật.
2. **DEF-04:** triển khai lên DB đã có schema waitlist cũ sẽ lỗi 500. Biện pháp tạm: mỗi môi trường dùng DB riêng; đây cũng là cách nhóm QA đã chạy.
3. **DEF-01/02:** dữ liệu vào sai bị chấp nhận hoặc gây 500. Ảnh hưởng thấp khi client là UI do nhóm tự viết.
4. Hai hành vi chưa có trong spec (OQ-QA-01, OQ-QA-02) cần chốt trước T04/T05, nếu không engine ghép sẽ phải sửa lại.
5. Phần giá trị cốt lõi của feature (ghép slot, offer, thông báo) chưa có, nên chưa thể đo Success Criteria nghiệp vụ.

## 5. Recommendations

- Sửa DEF-01 và DEF-02 trong `waitlistService` (phạm vi nhỏ), chạy lại API-06 → API-10.
- Tạo ticket riêng cho DEF-03 (error handler chung) và cho `toInt` dùng chung. Cả hai bắt buộc chạy regression-core.
- Ghi vào `HUONG-DAN-CHAY.md`/`doc/cicd.md`: test phải chạy trên DB riêng. Đưa đánh version migration vào backlog (ADR-005).
- Gửi OQ-QA-01, OQ-QA-02, OQ-QA-03 cho BA/PO trước khi bắt đầu T04.

## 6. QA Assessment

**Khuyến nghị của AI: Ready with Known Risks**, cho phạm vi T01–T03, để chuyển sang giai đoạn tiếp theo (phát triển T04 trên nền này, demo nội bộ).

Căn cứ:

- Tất cả AC trong phạm vi đã được xác minh. Riêng AC-01.4 đạt một phần.
- Các rủi ro ưu tiên (đồng thời, phân quyền, tích hợp luồng cũ) không lộ defect.
- Regression 101/101 pass.
- 4 defect đều ở mức Medium, không làm hỏng luồng chính và có hướng xử lý rõ.

Đây **không** phải khuyến nghị release production. Feature chưa có ghép slot (AC-01.7, US-03 đến US-06), và DEF-03 phải sửa trước khi chạy với dữ liệu thật.

<!-- VONG-2 -->

---

# Vòng 2 (08/12/2026): QA Assessment cho T01–T09

**Khuyến nghị của AI: Ready with Known Risks** (demo trên lớp và môi trường nội bộ; chưa phải production).

| Căn cứ | |
|---|---|
| AC đã xác minh | US-01…06, AC-01.7, AC-03.x, AC-06.x (trừ phần phụ thuộc B1–B10 chưa chốt) |
| Defect mở | 0 (DEF-01…04 đã đóng) |
| Rủi ro còn lại | RV-11…16; múi giờ; chưa test tải; auth demo; T10 chưa có |
| Việc cần trước khi release thật | Chốt B1–B10; xử lý RV-14, RV-16; thay auth demo |

Quyết định của nhóm: □ Ready  □ Ready with Known Risks  □ Not Ready — ____________________
