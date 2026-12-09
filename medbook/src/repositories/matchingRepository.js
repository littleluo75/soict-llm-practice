// Truy vấn chọn ứng viên (US-06). Điều kiện theo ComponentDesign "Hàm chọn ứng viên".
// Tham số $2 = múi giờ bệnh viện, $3 = số phút tối thiểu trước giờ khám.

const SLOT_STARTS_AT = "((s.date + s.start_time) at time zone $2)";

// Slot còn đề xuất được: trống, còn đủ thời gian, chưa bị giữ, không có lịch hoạt động.
const SLOT_OFFERABLE = `
  s.status = 'available'
  and ${SLOT_STARTS_AT} > now() + make_interval(mins => $3)
  and not exists (select 1 from slot_offers o where o.slot_id = s.id and o.status = 'offered')
  and not exists (
    select 1 from appointments a where a.slot_id = s.id and a.status in ('booked', 'confirmed'))`;

// Cặp (mục chờ e, slot s) hợp lệ.
const PAIR_ELIGIBLE = `
  e.status = 'waiting'
  and e.doctor_id = s.doctor_id
  and s.date between e.date_from and e.date_to
  and not exists (select 1 from slot_offers o where o.patient_id = e.patient_id and o.status = 'offered')
  -- đã từ chối hoặc bỏ lỡ chính slot này
  and not exists (
    select 1 from slot_offers o
    where o.slot_id = s.id and o.patient_id = e.patient_id and o.status in ('declined', 'expired'))
  -- vừa tự bỏ chính slot này (hủy lịch hoặc đã đổi sang slot khác)
  and not exists (
    select 1 from appointments a
    where a.slot_id = s.id and a.patient_id = e.patient_id and a.status = 'cancelled')`;

const NO_OVERLAP = `
  not exists (
    select 1 from appointments a
    join slots x on x.id = a.slot_id
    where a.patient_id = e.patient_id and a.status in ('booked', 'confirmed')
      and a.id is distinct from e.current_appointment_id
      and x.date = s.date and x.start_time < s.end_time and x.end_time > s.start_time)`;

// FIFO theo thời điểm đăng ký (PR-04). SKIP LOCKED: mục đang bị transaction khác xử lý thì bỏ qua.
async function findCandidates(client, { slotId, timezone, leadMinutes, limit = 20 }) {
  const result = await client.query(
    `select e.id as entry_id, e.patient_id, ${SLOT_STARTS_AT} as slot_starts_at,
       not (${NO_OVERLAP}) as overlaps
     from slots s
     join waitlist_entries e on ${PAIR_ELIGIBLE}
     where s.id = $1 and ${SLOT_OFFERABLE}
     order by e.created_at, e.id
     limit $4
     for update of e skip locked`,
    [slotId, timezone, leadMinutes, limit],
  );
  return result.rows;
}

async function findSlotsForEntry(client, { entryId, timezone, leadMinutes, limit = 5 }) {
  const result = await client.query(
    `select s.id as slot_id, e.patient_id, ${SLOT_STARTS_AT} as slot_starts_at
     from waitlist_entries e
     join slots s on ${PAIR_ELIGIBLE} and ${NO_OVERLAP}
     where e.id = $1 and ${SLOT_OFFERABLE}
     order by s.date, s.start_time, s.id
     limit $4
     for update of s skip locked`,
    [entryId, timezone, leadMinutes, limit],
  );
  return result.rows;
}

// Dữ liệu cho nội dung thông báo (không chứa dữ liệu y tế - SR-02).
async function describeSlot(client, slotId) {
  const result = await client.query(
    `select d.name as doctor, to_char(s.date, 'DD/MM/YYYY') as date,
       to_char(s.start_time, 'HH24:MI') as time
     from slots s join doctors d on d.id = s.doctor_id where s.id = $1`,
    [slotId],
  );
  const slot = result.rows[0];
  return `${slot.time} ngày ${slot.date} với ${slot.doctor}`;
}

module.exports = { findCandidates, findSlotsForEntry, describeSlot };
