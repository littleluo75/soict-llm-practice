const { query } = require("../db/pool");

function notificationSelect(where = "") {
  return `
    select
      n.id,
      n.user_id as "userId",
      n.kind,
      n.message,
      n.offer_id as "offerId",
      to_char(n.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      to_char(n.read_at, 'YYYY-MM-DD HH24:MI') as "readAt"
    from notifications n
    ${where}
    order by n.created_at desc, n.id desc
  `;
}

// Nhận client để ghi thông báo trong cùng transaction với thay đổi nghiệp vụ.
async function create(client, { userId, kind, message, offerId = null }) {
  const result = await client.query(
    `insert into notifications (user_id, kind, message, offer_id)
     values ($1, $2, $3, $4)
     returning id`,
    [userId, kind, message, offerId],
  );
  return result.rows[0];
}

async function createForPatient(client, { patientId, kind, message, offerId = null }) {
  await client.query(
    `insert into notifications (user_id, kind, message, offer_id)
     select id, $2, $3, $4 from users where patient_id = $1`,
    [patientId, kind, message, offerId],
  );
}

async function createForStaff(client, { kind, message }) {
  await client.query(
    `insert into notifications (user_id, kind, message)
     select id, $1, $2 from users where role = 'staff'`,
    [kind, message],
  );
}

async function findOwner(id) {
  const rows = await query("select user_id from notifications where id = $1", [id]);
  return rows[0] ? rows[0].user_id : null;
}

async function findDetailedById(id) {
  const rows = await query(notificationSelect("where n.id = $1"), [id]);
  return rows[0] || null;
}

async function listByUser(userId, { unreadOnly = false } = {}) {
  const where = unreadOnly ? "where n.user_id = $1 and n.read_at is null" : "where n.user_id = $1";
  return query(notificationSelect(where), [userId]);
}

async function markRead(id, userId) {
  const rows = await query(
    `update notifications set read_at = coalesce(read_at, now())
     where id = $1 and user_id = $2
     returning id`,
    [id, userId],
  );
  return rows[0] || null;
}

module.exports = {
  create,
  createForPatient,
  createForStaff,
  findOwner,
  findDetailedById,
  listByUser,
  markRead,
};
