# Kịch bản thuyết trình WB-3 — Activity 1: AI-Assisted Development

File slide: `BaoCao-Activity1.pptx` / `BaoCao-Activity1.pdf` (8 slide chính + 2 phụ lục). Mỗi slide có dòng "Mục tiêu" ở đầu: đọc dòng này trước rồi mới đọc nội dung.
Thời lượng gợi ý: khoảng 10 phút. Mỗi slide 1 đến 1,5 phút; phụ lục chỉ mở khi được hỏi.

Trước khi lên trình bày:
- Nhóm tự tick **PASS hoặc FAIL** ở slide 8 và điền người quyết định, ngày.
- Chạy sẵn `docker compose up --build`, kiểm tra `http://localhost:4300/health` trả 200.
- Chắc chắn không còn ai khác đang chờ cùng bác sĩ và ngày dùng để demo (người đăng ký trước nhận đề xuất trước).

---

## Slide 1. Mở đầu (khoảng 30 giây)

> Nhóm làm tính năng **danh sách chờ và đề xuất slot tự động** cho MedBook. Khi một lịch bị hủy, slot trống được đề xuất cho người đang chờ, họ có 15 phút để chấp nhận hoặc nhường người kế tiếp.
> Kết quả: 8 trên 9 chức năng hoàn thiện, `npm test` 128/128, regression cũ 47/47 giữ nguyên, test QA 38/38.

## Slide 2. Đầu vào (1 phút)

> Đầu vào gồm 5 nhóm tài liệu của WB-2: business requirement, user story, acceptance criteria, architecture decision, blueprint. Cộng với mã nguồn có sẵn và 47 test regression.
> Một điểm cần nói thẳng: repo không có file `spec/waitlist-feature.md` như workbook nhắc, nên nhóm dùng bộ WB-2 làm spec.

## Slide 3. Phân rã chức năng và chọn phạm vi (1,5 phút)

> Nhóm phân rã thành 9 chức năng, mỗi chức năng gắn user story và mức ưu tiên.
> Ngày 02/12 nhóm chọn F01 và F02 (đăng ký, xem, rút mục chờ) vì nhỏ và kiểm chứng được qua API.
> Ngày 08/12 mở rộng sang F03 đến F08, vì chức năng phải chạy được: có đề xuất thì phải có chấp nhận, từ chối, hết hạn thì vòng lặp mới đóng.
> F09, màn hình nhân viên, chưa làm.
> Mã T01 đến T10 là đơn vị hiện thực kỹ thuật, nằm trong `task-plan.md`.

*Nếu bị hỏi vì sao làm nhiều chức năng một lượt:* đây là lệch so với nguyên tắc mỗi lần một task. Nhóm giảm rủi ro bằng cờ `WAITLIST_ENABLED`, thứ tự khóa cố định và chạy lại toàn bộ regression.

## Slide 4. Kế hoạch hiện thực (1 phút)

> Kế hoạch ghi rõ file mới, file sửa theo từng lớp, 8 API mới, 7 API giữ đường dẫn nhưng đổi hành vi khi bật cờ, và migration.
> Chi tiết đến mức file để AI biết sửa file nào, không viết đè code cũ. Tắt cờ thì hệ thống chạy như bản cũ.

## Slide 5. Quy trình làm việc với AI (1,5 phút)

> Quy trình sáu bước: task plan, development context, code, unit test, review, quality gate. Mỗi bước có một file output.
> Chỗ con người quyết định khác AI: hạn trả lời đề xuất AI gợi ý 30 phút, nhóm đổi thành 15 phút; 4 trên 6 giả định nhóm chốt khác mặc định của AI; một góp ý review bị từ chối.
> Gap gặp phải: thiếu file spec, trùng khoảng ngày phải dùng exclusion constraint ở database, đăng ký song song vượt giới hạn phải khóa hàng, và migration không sửa schema cũ (DEF-04).

## Slide 6. Kiểm thử (1,5 phút)

> Có ba lớp: regression-core 47/47 (file không sửa), toàn bộ `npm test` 128/128, và 38 test QA hộp đen qua HTTP. QA tìm ra 4 defect, đã sửa.
> Bảng bên phải ánh xạ từng nhóm AC sang file test. Expected lấy từ AC, không lấy từ code.

*Nếu bị hỏi:* code và test do cùng một AI viết, nên nhóm cần tự đi tay luồng chính.

## Slide 7. Triển khai và chạy thử (2 phút)

> Bốn lệnh theo hướng dẫn: dựng DB, migrate và seed, chạy test và lint, dựng lại bằng Docker.
> Lưu ý: test xóa dữ liệu nên phải dùng `DATABASE_URL` riêng.

Demo theo 5 bước trên slide:
1. Đăng nhập Linh, đăng ký chờ một bác sĩ và khoảng ngày.
2. Đăng nhập nhân viên Mai, mở một slot trống trong khoảng ngày đó.
3. Quay lại Linh: có đề xuất, còn 15 phút, có thông báo.
4. Linh bấm Chấp nhận: lịch mới ở trạng thái booked, mục chờ chuyển sang fulfilled.
5. Nhân viên xác nhận lịch: lịch chuyển sang confirmed.

*Nhánh khác:* từ chối hoặc hết hạn thì đề xuất chuyển cho người kế tiếp. Muốn demo hết hạn nhanh, đặt `OFFER_TTL_MINUTES=1`.

## Slide 8. Quality gate (1 phút)

> AI đánh giá các tiêu chí đều đạt và đề xuất PASS. Quyết định PASS hay FAIL là của nhóm: (đọc kết quả đã tick).
> Còn mở, nói thẳng: F09 chưa làm; B5 đến B10 chờ nhóm chốt; múi giờ và auth demo là tech debt; code và test cùng một AI viết.

---

## Phụ lục A (slide 9). Phụ thuộc giữa các chức năng

Dùng khi hỏi vì sao chọn thứ tự này. F03 là chức năng trung tâm: không có đề xuất thì F04 đến F07 không có gì để xử lý. F08 cần kết quả của F05 và F06.

## Phụ lục B (slide 10). Business rule và quy tắc mới

Dùng khi hỏi quy tắc nghiệp vụ nào có sẵn, quy tắc nào nhóm đặt thêm (giữ 2 lần bỏ lỡ, ngưỡng 120 phút, giữ chỗ khi từ chối).

---

## Câu hỏi có thể gặp

| Câu hỏi | Gợi ý trả lời |
|---|---|
| Input đầu vào là gì? | 5 nhóm tài liệu WB-2 (slide 2); thiếu `spec/waitlist-feature.md` nên dùng WB-2 |
| Vì sao chọn chức năng này trước? | F01, F02 nhỏ, kiểm chứng được; sau đó F03 đến F08 để vòng lặp chạy trọn (slide 3, 9) |
| Test có bám yêu cầu không? | Có, ánh xạ AC sang file test (slide 6) |
| Có chạy được thật không? | Có, demo slide 7; đã chạy trên image Docker |
| Con người quyết định gì khác AI? | Hạn 15 phút thay vì 30; A1 đến A4 (slide 5) |
| Còn gì chưa xong? | F09, B5 đến B10, RV-11 đến 16 (slide 8) |
