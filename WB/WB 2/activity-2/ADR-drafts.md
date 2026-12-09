# ADR-drafts.md — Bản nháp ADR cho tính năng Waitlist

Repo ghi mỗi quyết định kiến trúc thành một ADR trong `doc/adr/` (001–007). Ba bản nháp dưới đây tiếp nối, theo cùng khuôn. **Trạng thái: Đề xuất**, chờ Software Architect phê duyệt.

---

## ADR-008: Giữ slot cho offer bằng bảng `slot_offers`, không thêm trạng thái slot

- **Liên quan:** ADR-003, ADR-004
- **Bối cảnh:** Khi một slot được đề xuất cho bệnh nhân trong danh sách chờ, người khác không được đặt slot đó cho tới khi offer kết thúc (AC-06.1, AC-06.6). `slots.status` chỉ có `available`/`booked` và đã mang hai nghĩa (có lịch, bị chặn).
- **Phương án:**

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| Thêm `held` vào `slots.status` | Truy vấn đơn giản | Sửa CHECK; mọi truy vấn và UI đọc `status` phải biết giá trị mới; thêm nguồn lệch dữ liệu (ADR-003) |
| **Offer mở là nguồn sự thật cho việc giữ chỗ** ✅ | Không đổi bảng cũ; unique index bảo đảm một offer mở mỗi slot | Ba truy vấn đọc và `bookAppointment` phải kiểm thêm `slot_offers` |

- **Quyết định:** Slot đang có offer mở vẫn `available`. Danh sách slot trống loại slot có offer mở; `bookAppointment` trả 409 nếu có offer mở sau khi khóa slot. Unique index `one_open_offer_per_slot` và `one_open_offer_per_patient`; chèn offer dùng `ON CONFLICT DO NOTHING`.
- **Hệ quả:** Giữ nguyên hợp đồng API và test cũ. Truy vấn đọc thêm một `NOT EXISTS`.

---

## ADR-009: Xử lý hết hạn offer bằng sweeper trong tiến trình

- **Liên quan:** ADR-004
- **Bối cảnh:** AC-06.5 yêu cầu offer quá hạn tự chuyển cho người kế tiếp. Repo không có scheduler; PRD loại hạ tầng ngoài (chỉ app + DB).
- **Phương án:** (1) Hết hạn "lười" khi có request; (2) **sweeper `setInterval` trong cùng tiến trình** ✅; (3) job queue/broker; (4) `pg_cron`.
- **Quyết định:** `runSweepOnce()` lấy offer `offered` có `expires_at <= now()` bằng `FOR UPDATE SKIP LOCKED`, xử lý từng offer trong transaction riêng. `startSweeper()` chỉ được gọi trong `start()` khi `WAITLIST_ENABLED=true`. `accept` vẫn tự kiểm hạn, nên tính đúng đắn không phụ thuộc sweeper.
- **Hệ quả:** Không thêm hạ tầng. Test gọi `runSweepOnce()` trực tiếp. Nếu sau này chạy nhiều bản app, `SKIP LOCKED` tránh xử lý trùng.
- **Xem lại khi:** cần thông báo ngoài ứng dụng hoặc nhiều tác vụ nền khác.

---

## ADR-010: Ngoại lệ "service gọi service" cho việc ghép danh sách chờ

- **Liên quan:** ADR-006
- **Bối cảnh:** ADR-006 quy định mỗi tầng chỉ gọi tầng ngay dưới. Việc ghép phải chạy **trong cùng transaction** với việc giải phóng slot (hủy lịch, mở lại, tạo slot), nếu không slot có thể bị đặt trực tiếp giữa hai transaction.
- **Phương án:** (1) Nhân bản logic ghép vào từng service; (2) route gọi hai service liên tiếp (mất tính nguyên tử); (3) **`appointmentService` và `slotService` gọi `offerService.matchSlot(client, slotId)`, truyền `client` của transaction** ✅.
- **Quyết định:** Cho phép đúng một chiều gọi: `appointmentService`/`slotService`/`waitlistService` → `offerService`. `offerService` chỉ gọi repository, không gọi ngược service khác.
- **Hệ quả:** Một ngoại lệ có giới hạn, ghi rõ để người sau không mở rộng tùy tiện.

---

### Việc cập nhật tài liệu repo kèm theo

| Tài liệu | Cập nhật |
| --- | --- |
| `doc/prod.md` | Thêm tính năng vào phạm vi, luồng demo, API contract, lỗi mới |
| `doc/data-model.md` | Thêm 3 bảng, vòng đời offer/mục chờ, index |
| `doc/backend-flows.md` | Sơ đồ luồng chấp nhận offer và thứ tự khóa |
| `doc/adr/README.md` | Thêm ADR-008…010 |
| `README.md` | Biến môi trường mới, kịch bản demo |
