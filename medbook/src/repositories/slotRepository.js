const { query } = require("../db/pool");
const waitlistConfig = require("../config/waitlist");

// AC-06.11: slot đang giữ cho một offer mở không hiện là còn trống.
function notHeldClause(alias = "s") {
  if (!waitlistConfig.isEnabled()) return "";
  return ` and not exists (select 1 from slot_offers o where o.slot_id = ${alias}.id and o.status = 'offered')`;
}

function slotSelect(where = "") {
  return `
    select
      s.id,
      s.doctor_id as "doctorId",
      d.name as "doctorName",
      d.title,
      d.room,
      sp.id as "specializationId",
      sp.name as specialization,
      to_char(s.date, 'YYYY-MM-DD') as date,
      to_char(s.start_time, 'HH24:MI') as "startTime",
      to_char(s.end_time, 'HH24:MI') as "endTime",
      s.status
    from slots s
    join doctors d on d.id = s.doctor_id
    join specializations sp on sp.id = d.specialization_id
    ${where}
    order by s.date, s.start_time, d.name
  `;
}

async function listAvailable() {
  return query(slotSelect(`where s.status = 'available' and s.date >= current_date${notHeldClause()}`));
}

async function listAllUpcoming({ date } = {}) {
  const params = [];
  let where = "where s.date >= current_date";
  if (date) {
    params.push(date);
    where += ` and s.date = $${params.length}`;
  }
  return query(slotSelect(where), params);
}

async function listAvailableByDoctor(doctorId, date) {
  const params = [doctorId];
  let where = `where s.doctor_id = $1 and s.status = 'available' and s.date >= current_date${notHeldClause()}`;
  if (date) {
    params.push(date);
    where += ` and s.date = $${params.length}`;
  }
  return query(slotSelect(where), params);
}

async function insert(client, { doctorId, date, startTime, endTime, status = "available" }) {
  const result = await client.query(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [doctorId, date, startTime, endTime, status],
  );
  return result.rows[0].id;
}

async function findDetailedById(id) {
  const rows = await query(slotSelect("where s.id = $1"), [id]);
  return rows[0] || null;
}

async function findForUpdate(client, slotId) {
  const result = await client.query(
    `select id, doctor_id, status,
       to_char(start_time, 'HH24:MI') as start_time, to_char(end_time, 'HH24:MI') as end_time
     from slots where id = $1 for update`,
    [slotId],
  );
  return result.rows[0] || null;
}

async function updateStatus(client, slotId, status) {
  await client.query("update slots set status = $2 where id = $1", [slotId, status]);
}

async function update(client, { id, startTime, endTime, status }) {
  await client.query(
    `update slots
     set
       start_time = coalesce($2, start_time),
       end_time = coalesce($3, end_time),
       status = coalesce($4, status)
     where id = $1`,
    [id, startTime || null, endTime || null, status || null],
  );
}

module.exports = {
  slotSelect,
  notHeldClause,
  listAvailable,
  listAllUpcoming,
  listAvailableByDoctor,
  insert,
  findDetailedById,
  findForUpdate,
  updateStatus,
  update,
};
