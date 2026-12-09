const { query } = require("../db/pool");

// Mục chờ "mở" là mục còn tham gia ghép slot.
const OPEN_STATUSES = ["waiting", "offered"];

function entrySelect(where = "") {
  return `
    select
      e.id,
      e.patient_id as "patientId",
      e.doctor_id as "doctorId",
      d.name as "doctorName",
      sp.name as specialization,
      d.room,
      to_char(e.date_from, 'YYYY-MM-DD') as "dateFrom",
      to_char(e.date_to, 'YYYY-MM-DD') as "dateTo",
      e.type,
      e.current_appointment_id as "currentAppointmentId",
      e.status,
      to_char(e.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      to_char(e.closed_at, 'YYYY-MM-DD HH24:MI') as "closedAt"
    from waitlist_entries e
    join doctors d on d.id = e.doctor_id
    join specializations sp on sp.id = d.specialization_id
    ${where}
    order by e.created_at desc, e.id desc
  `;
}

async function currentDate() {
  const rows = await query("select to_char(current_date, 'YYYY-MM-DD') as today");
  return rows[0].today;
}

// Tuần tự hóa các thao tác waitlist của cùng một bệnh nhân (chống vượt giới hạn khi gửi song song).
// NO KEY UPDATE không xung đột với KEY SHARE mà FK của appointments lấy khi đặt lịch.
async function lockPatient(client, patientId) {
  const result = await client.query(
    "select id from patients where id = $1 for no key update",
    [patientId],
  );
  return result.rows[0] || null;
}

async function countOpenByPatient(client, patientId) {
  const result = await client.query(
    `select count(*)::int as count from waitlist_entries
     where patient_id = $1 and status = any($2)`,
    [patientId, OPEN_STATUSES],
  );
  return result.rows[0].count;
}

// Mục chờ đang mở của cùng bệnh nhân + bác sĩ có khoảng ngày giao với [dateFrom, dateTo] (A1).
async function findOpenOverlapping(client, { patientId, doctorId, dateFrom, dateTo }) {
  const result = await client.query(
    `select id from waitlist_entries
     where patient_id = $1 and doctor_id = $2 and status = any($3)
       and date_from <= $5::date and date_to >= $4::date
     limit 1`,
    [patientId, doctorId, OPEN_STATUSES, dateFrom, dateTo],
  );
  return result.rows[0] || null;
}

async function create(client, { patientId, doctorId, dateFrom, dateTo, type, currentAppointmentId, createdBy }) {
  const result = await client.query(
    `insert into waitlist_entries
       (patient_id, doctor_id, date_from, date_to, type, current_appointment_id, created_by)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id`,
    [patientId, doctorId, dateFrom, dateTo, type, currentAppointmentId, createdBy],
  );
  return result.rows[0];
}

async function findDetailedById(id) {
  const rows = await query(entrySelect("where e.id = $1"), [id]);
  return rows[0] || null;
}

async function listByPatient(patientId) {
  return query(entrySelect("where e.patient_id = $1"), [patientId]);
}

async function findForUpdate(client, id) {
  const result = await client.query(
    "select id, patient_id, status from waitlist_entries where id = $1 for update",
    [id],
  );
  return result.rows[0] || null;
}

async function setStatus(client, id, status, { missCount = null } = {}) {
  await client.query(
    "update waitlist_entries set status = $2, miss_count = coalesce($3, miss_count) where id = $1",
    [id, status, missCount],
  );
}

async function findFullForUpdate(client, id) {
  const result = await client.query(
    `select id, patient_id, doctor_id, type, current_appointment_id, status, miss_count
     from waitlist_entries where id = $1 for update`,
    [id],
  );
  return result.rows[0] || null;
}

// AC-03.9: bệnh nhân hủy lịch gốc → mục chờ giữ nguyên, chỉ bỏ liên kết.
async function unlinkAppointment(client, appointmentId) {
  await client.query(
    `update waitlist_entries set current_appointment_id = null
     where current_appointment_id = $1 and status = any($2)`,
    [appointmentId, OPEN_STATUSES],
  );
}

// Mục chờ đã qua ngày mong muốn (StateTransition §2).
async function expirePastEntries() {
  const rows = await query(
    `update waitlist_entries set status = 'expired', closed_at = now()
     where status = 'waiting' and date_to < current_date
     returning id`,
  );
  return rows.length;
}

async function close(client, id, status) {
  await client.query(
    "update waitlist_entries set status = $2, closed_at = now() where id = $1",
    [id, status],
  );
}

module.exports = {
  OPEN_STATUSES,
  currentDate,
  lockPatient,
  countOpenByPatient,
  findOpenOverlapping,
  create,
  findDetailedById,
  listByPatient,
  findForUpdate,
  findFullForUpdate,
  setStatus,
  unlinkAppointment,
  expirePastEntries,
  close,
};
