# Kịch bản thuyết trình Activity 2: QA

File slide: `BaoCao-Activity2.pptx` / `BaoCao-Activity2.pdf` (7 slide). Thời lượng: 5 phút. Mỗi slide có dòng "Mục tiêu" ở đầu: đọc dòng này trước rồi mới đọc bảng.

Trước khi lên trình bày:
- Nhóm tự tick một ô ở slide 7 (Ready / Ready with Known Risks / Not Ready).
- Đối chiếu slide 6 với việc nhóm thực sự đã làm; sửa nếu không khớp.
- Chạy sẵn `DATABASE_URL=postgres://medbook:medbook@localhost:55432/medbook_test node --test --test-concurrency=1 tests/qa/*.test.js` nếu cô muốn xem test chạy trực tiếp (dùng database riêng, vì test xóa dữ liệu).

---

## Slide 1. Mở đầu (khoảng 15 giây)

> Ở Activity 2, nhóm đóng vai đội QA: nhận gói bàn giao của Activity 1 và kiểm thử qua HTTP, không dựa vào mã nguồn.

## Slide 2. QA context (45 giây)

> Phạm vi là US-01 đến US-06: đăng ký chờ, ghép slot, chấp nhận, từ chối, hết hạn, thông báo. Ngoài phạm vi: kiểm thử tải, bảo mật của auth demo, màn hình nhân viên.
> Năm rủi ro ưu tiên: đồng thời; dữ liệu vào lạ; rò rỉ quyền; tương tác với luồng cũ; migration và cờ tính năng trên môi trường đã có dữ liệu.

*Nếu bị hỏi vì sao chọn năm rủi ro này:* đây là chỗ unit test của nhóm phát triển phủ yếu nhất, ví dụ unit test chỉ thử hai request song song.

## Slide 3. Chiến lược kiểm thử (1 phút)

> Chọn ba loại: API testing hộp đen, integration testing với PostgreSQL thật, và smoke trên Docker.
> Không làm end-to-end qua giao diện ở vòng 1 vì lúc đó chưa có UI; thay bằng luồng E2E mức API. Không làm kiểm thử tải vì chưa có yêu cầu phi chức năng đo được.
> Expected result lấy từ acceptance criteria và API specification, không lấy từ code. Test chạy trên database QA riêng.

## Slide 4. Thiết kế và thực thi test (1 phút)

> Có ba tệp test: 16 test API, 12 test integration và 10 test offer-flow, tổng 38.
> Kết quả sau khi sửa: QA 38/38, `npm test` 128/128 gồm cả 47 regression-core, lint sạch.
> Vòng 1 có 5 test fail, quy về 4 defect; vòng 2 thêm 10 test cho luồng đề xuất.

## Slide 5. Phân tích defect (1 phút)

> QA tìm ra bốn defect, đều mức Medium, không có Critical hay High:
> - DEF-01: id như `"1abc"` hoặc `1.5` được chấp nhận, do hàm `toInt` dùng `parseInt`.
> - DEF-02: id vượt int32 làm hệ thống trả 500, do không kiểm cận trên.
> - DEF-03: lỗi 500 lộ nguyên thông điệp của PostgreSQL, do error handler trả `error.message`.
> - DEF-04: migration không đồng bộ với schema cũ, do không kiểm phiên bản schema.
> Cả bốn đã sửa. DEF-01 và DEF-03 nằm trong mã dùng chung nên nhóm chạy lại toàn bộ 47 test regression-core.

## Slide 6. Phối hợp Human và AI (45 giây)

> AI viết QA context, thiết kế và chạy 38 test, phân tích nguyên nhân và đề xuất mức sẵn sàng. Con người chọn loại kiểm thử và phạm vi, xác nhận expected theo AC, và quyết định kết luận cuối.
> Một ví dụ cụ thể: ở review, nhóm từ chối góp ý RV-05; sau khi QA chứng minh đó chính là DEF-01, nhóm đổi quyết định và sửa.
> Nói thẳng hạn chế: code, test và QA do cùng một AI viết, nên cần người đi tay luồng chính.

## Slide 7. QA Assessment (45 giây)

> Căn cứ: US-01 đến US-06 đã xác minh, không còn defect mở, QA 38/38, `npm test` 128/128.
> Rủi ro còn lại: RV-11 đến RV-16, múi giờ, chưa kiểm thử tải, auth demo, chưa có màn hình nhân viên.
> AI đề xuất Ready with Known Risks, cho phạm vi demo trên lớp và môi trường nội bộ, chưa phải production. Quyết định của nhóm là: (đọc ô đã tick).

---

## Câu hỏi có thể gặp

| Câu hỏi | Gợi ý trả lời |
|---|---|
| Vì sao không test UI? | Vòng 1 chưa có UI; thay bằng E2E mức API và smoke Docker (slide 3) |
| Expected lấy ở đâu? | Từ AC và API specification, không từ code (slide 3) |
| QA tìm được gì mà dev chưa thấy? | Bốn defect DEF-01…04 (slide 5) |
| Test có độc lập không? | Không hoàn toàn: cùng một AI viết code và test (slide 6) |
| Đã sẵn sàng release chưa? | Chưa phải production; chỉ Ready with Known Risks cho demo và nội bộ (slide 7) |
| Còn rủi ro gì? | RV-11…16, múi giờ, tải, auth demo, F09 (slide 7) |
