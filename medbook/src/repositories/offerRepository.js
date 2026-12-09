const { query } = require("../db/pool");

function offerSelect(where = "") {
  return `
    select
      o.id,
      o.entry_id as "entryId",
      o.slot_id as "slotId",
      o.patient_id as "patientId",
      o.status,
      o.expires_at as "expiresAt",
      to_char(o.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      o.resolved_at as "resolvedAt",
      o.reason,
      o.appointment_id as "appointmentId",
      s.doctor_id as "doctorId",
      d.name as "doctorName",
      d.room,
      to_char(s.date, 'YYYY-MM-DD') as date,
      to_char(s.start_time, 'HH24:MI') as "startTime",
      to_char(s.end_time, 'HH24:MI') as "endTime"
    from slot_offers o
    join slots s on s.id = o.slot_id
    join doctors d on d.id = s.doctor_id
    ${where}
    order by o.created_at desc, o.id desc
  `;
}

// Chèn offer mở. Hạn phản hồi không vượt quá giờ bắt đầu của slot. Trả về null nếu vi phạm một trong hai unique index
// (slot đã có offer mở, hoặc bệnh nhân đã có offer mở) — không làm hỏng transaction.
async function createOpen(client, { entryId, slotId, patientId, ttlMinutes, slotStartsAt = null }) {
  const result = await client.query(
    `insert into slot_offers (entry_id, slot_id, patient_id, status, expires_at)
     values ($1, $2, $3, 'offered', least(now() + make_interval(mins => $4), $5::timestamptz))
     on conflict do nothing
     returning id`,
    [entryId, slotId, patientId, ttlMinutes, slotStartsAt],
  );
  return result.rows[0] || null;
}

async function findDetailedById(id) {
  const rows = await query(offerSelect("where o.id = $1"), [id]);
  return rows[0] || null;
}

async function listByPatient(patientId) {
  return query(offerSelect("where o.patient_id = $1"), [patientId]);
}

async function findOpenByEntryForUpdate(client, entryId) {
  const result = await client.query(
    `select id, entry_id, slot_id, patient_id, status from slot_offers
     where entry_id = $1 and status = 'offered'
     for update`,
    [entryId],
  );
  return result.rows[0] || null;
}

async function findById(id) {
  const rows = await query(
    "select id, entry_id, slot_id, patient_id, status from slot_offers where id = $1",
    [id],
  );
  return rows[0] || null;
}

// "expired" tính theo now() của database, không phụ thuộc sweeper đã chạy hay chưa (S3).
async function findForUpdate(client, id) {
  const result = await client.query(
    `select id, entry_id, slot_id, patient_id, status, expires_at <= clock_timestamp() as expired
     from slot_offers where id = $1 for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function findOpenBySlotForUpdate(client, slotId) {
  const result = await client.query(
    `select id, entry_id, slot_id, patient_id, status from slot_offers
     where slot_id = $1 and status = 'offered'
     for update`,
    [slotId],
  );
  return result.rows[0] || null;
}

async function findOpenByEntry(client, entryId) {
  const result = await client.query(
    "select id, slot_id from slot_offers where entry_id = $1 and status = 'offered'",
    [entryId],
  );
  return result.rows[0] || null;
}

async function listDueIds() {
  const rows = await query(
    `select id, slot_id from slot_offers
     where status = 'offered' and expires_at <= now()
     order by expires_at, id`,
  );
  return rows;
}

async function resolve(client, id, { status, resolvedBy = null, reason = null, appointmentId = null }) {
  await client.query(
    `update slot_offers
     set status = $2, resolved_at = now(), resolved_by = $3, reason = $4, appointment_id = $5
     where id = $1`,
    [id, status, resolvedBy, reason, appointmentId],
  );
}

module.exports = {
  createOpen,
  findDetailedById,
  listByPatient,
  findOpenByEntryForUpdate,
  findById,
  findForUpdate,
  findOpenBySlotForUpdate,
  findOpenByEntry,
  listDueIds,
  resolve,
};
