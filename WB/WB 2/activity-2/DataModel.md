# DataModel.md — Bước 4: Data View

Chỉ **thêm 3 bảng**. Không sửa bảng cũ, không đổi CHECK của `slots.status` (D1, ADR-003). Slot đang có offer mở vẫn là `available`; việc giữ chỗ được thể hiện bằng offer.

## 1. Entity

| Entity | Loại | Purpose | Requirement / Rule |
| --- | --- | --- | --- |
| `patients`, `users` | Reuse | Chủ mục chờ, offer, thông báo | BR-12 |
| `doctors` | Reuse | Tiêu chí ghép | BR-01 |
| `slots` | Reuse | `FOR UPDATE` là điểm tuần tự hóa | BR-03, BR-07 |
| `appointments` | Reuse | Lịch mới khi chấp nhận; lịch cũ bị hủy | BR-03, BR-08 |
| `waitlist_entries` | **New** | Mong muốn chờ | US-01, US-02 |
| `slot_offers` | **New** | Đề xuất slot cho một mục chờ | US-03, US-04, US-06 |
| `notifications` | **New** | Thông báo trong ứng dụng | US-05 |

## 2. SQL đề xuất (thêm vào `migrate.js`)

```sql
create table if not exists waitlist_entries (
  id serial primary key,
  patient_id integer not null references patients(id),
  doctor_id integer not null references doctors(id),
  date_from date not null,
  date_to date not null,
  type varchar(20) check (type in ('in_person', 'online')),      -- null = loại nào cũng được (Q2)
  current_appointment_id integer references appointments(id),     -- lịch muốn đổi (Q3)
  status varchar(20) not null default 'waiting'
    check (status in ('waiting', 'offered', 'fulfilled', 'removed', 'expired')),
  miss_count integer not null default 0,                          -- số lần hết hạn liên tiếp (Q6)
  created_by integer references users(id),                        -- nhân viên đăng ký hộ
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check (date_to >= date_from)
);

create unique index if not exists one_open_entry_per_patient_doctor
  on waitlist_entries(patient_id, doctor_id)
  where status in ('waiting', 'offered');                         -- AC-01.3 (Cần xác nhận: theo bác sĩ hay theo bác sĩ + khoảng ngày)

create table if not exists slot_offers (
  id serial primary key,
  entry_id integer not null references waitlist_entries(id),
  slot_id integer not null references slots(id),
  patient_id integer not null references patients(id),
  status varchar(20) not null default 'offered'
    check (status in ('offered', 'accepted', 'declined', 'expired', 'cancelled', 'unavailable')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by integer references users(id),                       -- null = hệ thống
  reason text,                                                    -- bắt buộc khi nhân viên hủy
  appointment_id integer references appointments(id)             -- lịch tạo ra khi accepted
);

create unique index if not exists one_open_offer_per_slot
  on slot_offers(slot_id) where status = 'offered';               -- PR-01, D2
create unique index if not exists one_open_offer_per_patient
  on slot_offers(patient_id) where status = 'offered';            -- AC-06.7, D2
create index if not exists slot_offers_open_expiry
  on slot_offers(expires_at) where status = 'offered';            -- sweeper

create table if not exists notifications (
  id serial primary key,
  user_id integer not null references users(id),
  kind varchar(40) not null,                                      -- offer_created, offer_expired, offer_accepted, offer_unavailable
  message text not null,                                          -- không chứa dữ liệu y tế (Q16)
  offer_id integer references slot_offers(id),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
```

`seed.resetData()` dùng `TRUNCATE ... CASCADE` trên `patients`, `slots`, `appointments`…, nên ba bảng mới (có FK tới các bảng đó) được dọn theo. Test regression không cần sửa.

## 3. Truy vấn quan trọng

**Loại slot đang giữ khỏi danh sách trống** (`listAvailable`, `listAvailableByDoctor`, `searchDoctors`):
```sql
and not exists (select 1 from slot_offers o where o.slot_id = s.id and o.status = 'offered')
```

**Chọn ứng viên cho slot S** (trong transaction, sau khi đã khóa S):
```sql
select e.* from waitlist_entries e
where e.status = 'waiting'
  and e.doctor_id = $doctorId
  and $slotDate between e.date_from and e.date_to
  and (e.type is null or e.type = $preferredType)                 -- Q2
  and not exists (select 1 from slot_offers o
                  where o.patient_id = e.patient_id and o.status = 'offered')
  and not exists (select 1 from slot_offers o
                  where o.entry_id = e.id and o.slot_id = $slotId)  -- không mời lại cùng slot
  and not exists (                                                -- BR-02, trừ lịch muốn đổi
    select 1 from appointments a join slots s2 on s2.id = a.slot_id
    where a.patient_id = e.patient_id
      and a.status in ('booked', 'confirmed')
      and a.id is distinct from e.current_appointment_id
      and s2.date = $slotDate
      and s2.start_time < $slotEnd and s2.end_time > $slotStart)
order by e.created_at                                             -- PR-04 (Q1)
limit 1
for update of e skip locked;
```
Chèn offer bằng `INSERT ... ON CONFLICT DO NOTHING RETURNING id`. Không có dòng trả về nghĩa là va chạm một trong hai index → thử ứng viên kế tiếp. Cách này tránh lỗi `23505` làm hỏng transaction (PostgreSQL hủy cả transaction khi gặp lỗi, nếu không dùng savepoint).

Lưu ý: `type` của slot không tồn tại; loại khám được chọn khi đặt. Lịch mới tạo khi chấp nhận dùng `e.type`, hoặc `in_person` nếu null (**Cần xác nhận** Q2).

## 4. Consistency, concurrency, idempotency

| Ràng buộc | Cơ chế | Rule |
| --- | --- | --- |
| Một slot ≤ 1 lịch hoạt động | `FOR UPDATE` trên slot + index cũ | BR-03 |
| Một slot ≤ 1 offer mở; một bệnh nhân ≤ 1 offer mở | Partial unique index + `ON CONFLICT DO NOTHING` | PR-01, AC-06.7 |
| Đặt trực tiếp không lọt qua offer | `bookAppointment` kiểm offer mở sau khi khóa slot | AC-06.6 |
| Chấp nhận nguyên tử | Một transaction; thứ tự khóa D3 | AC-03.1, AC-03.7 |
| Không deadlock | Mọi luồng khóa theo D3; slot theo id tăng dần (ADR-004) | — |
| Idempotent | Trạng thái kiểm dưới khóa; lần thứ hai trả 409 | AC-03.8 |
| Hết hạn không phụ thuộc sweeper | `accept` so `expires_at` với `now()` của DB | AC-03.4 |
| Sweeper không chạy trùng | `FOR UPDATE SKIP LOCKED` | K-05 |
| Mốc thời gian | Mọi so sánh dùng `now()` của DB; ghép ngày/giờ slot theo múi giờ bệnh viện (**Cần xác nhận** K-07) | AC-06.8 |
