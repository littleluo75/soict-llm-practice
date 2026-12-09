/**
 * T03 — US-01 Đăng ký danh sách chờ, US-02 Xem/rút mục chờ.
 * Test hành vi qua HTTP thật + PostgreSQL thật (cùng cách với regression-core).
 *
 * Seed (src/db/seed.js):
 *   user 1 = patient (patientId 1) — appointment 1 'booked', slot 2, bác sĩ 1
 *   user 2 = staff
 *   user 3 = patient (patientId 2) — appointment 2 'confirmed', slot 7, bác sĩ 4
 */
process.env.WAITLIST_ENABLED = "true";
delete process.env.WAITLIST_MAX_OPEN_ENTRIES;
delete process.env.WAITLIST_MAX_RANGE_DAYS;
// File này chỉ kiểm đăng ký/rút (T03): đặt ngưỡng rất lớn để không slot nào được ghép.
// Hành vi ghép (T04–T07) nằm ở offer.test.js.
process.env.OFFER_MIN_LEAD_MINUTES = "5256000";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestServer, dbToday, addDays, pool } = require("./helpers/testServer");
const { MESSAGES } = require("../src/services/waitlistService");

const PATIENT_1 = 1;
const STAFF = 2;
const PATIENT_2 = 3;

const srv = createTestServer();
let today;

function register(body, userId = PATIENT_1) {
  return srv.request("/api/waitlist", { method: "POST", userId, body });
}

function validBody(overrides = {}) {
  // Khoảng 7 ngày tính cả hai đầu = đúng giới hạn A4.
  return { doctorId: 1, dateFrom: today, dateTo: addDays(today, 6), ...overrides };
}

async function countEntries() {
  const { rows } = await pool.query("select count(*)::int as count from waitlist_entries");
  return rows[0].count;
}

test.before(async () => {
  await srv.start();
  today = await dbToday();
});

test.beforeEach(async () => {
  process.env.WAITLIST_ENABLED = "true";
  await srv.reset();
});

test.after(async () => {
  await srv.stop();
});

// ---------- AC-01.1 Happy path ----------

test("AC-01.1: patient registers → 201, entry 'waiting' with registration time", async () => {
  const { status, body } = await register(validBody({ type: "online" }));
  assert.equal(status, 201);
  const entry = body.data;
  assert.equal(entry.patientId, 1);
  assert.equal(entry.doctorId, 1);
  assert.equal(entry.status, "waiting");
  assert.equal(entry.type, "online");
  assert.equal(entry.dateFrom, today);
  assert.equal(entry.dateTo, addDays(today, 6));
  assert.equal(entry.currentAppointmentId, null);
  assert.ok(entry.createdAt, "ghi nhận thời điểm đăng ký");
  assert.ok(entry.doctorName);
  assert.equal(entry.offer, null, "không có slot đủ điều kiện → không tạo offer");
});

test("AC-01.1 / US-02: the new entry appears in my waitlist", async () => {
  const created = (await register(validBody())).body.data;
  const { status, body } = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(status, 200);
  assert.equal(body.data.length, 1);
  assert.equal(body.data[0].id, created.id);
  assert.equal(body.data[0].status, "waiting");
});

// ---------- AC-01.2 Link to an existing appointment ----------

test("AC-01.2: entry links the patient's current appointment, which stays unchanged", async () => {
  const { status, body } = await register(validBody({ currentAppointmentId: 1 }));
  assert.equal(status, 201);
  assert.equal(body.data.currentAppointmentId, 1);

  const mine = await srv.request("/api/my-appointments", { userId: PATIENT_1 });
  const appointment = mine.body.data.find((a) => a.id === 1);
  assert.equal(appointment.status, "booked");
});

test("AC-01.2/A3: linking another patient's appointment → 403", async () => {
  const { status, body } = await register(validBody({ doctorId: 4, currentAppointmentId: 2 }));
  assert.equal(status, 403);
  assert.equal(body.error, MESSAGES.appointmentNotOwned);
  assert.equal(await countEntries(), 0);
});

test("AC-01.2/A3: linking an appointment of a different doctor → 400", async () => {
  const { status, body } = await register(validBody({ doctorId: 2, currentAppointmentId: 1 }));
  assert.equal(status, 400);
  assert.equal(body.error, MESSAGES.appointmentOtherDoctor);
});

test("AC-01.2/A3: linking a cancelled appointment → 409", async () => {
  await srv.request("/api/appointments/1/cancel", { method: "POST", userId: PATIENT_1 });
  const { status, body } = await register(validBody({ currentAppointmentId: 1 }));
  assert.equal(status, 409);
  assert.equal(body.error, MESSAGES.appointmentInactive);
  assert.equal(await countEntries(), 0);
});

test("AC-01.2/A3: linking a non-existent appointment → 404", async () => {
  const { status, body } = await register(validBody({ currentAppointmentId: 9999 }));
  assert.equal(status, 404);
  assert.equal(body.error, MESSAGES.appointmentNotFound);
});

// ---------- AC-01.3 / A1 Duplicate = same doctor + overlapping date range ----------

test("AC-01.3/A1: overlapping range with the same doctor → 409, no second record", async () => {
  assert.equal((await register(validBody())).status, 201);
  const { status, body } = await register(validBody({ dateFrom: addDays(today, 3), dateTo: addDays(today, 9) }));
  assert.equal(status, 409);
  assert.equal(body.error, MESSAGES.duplicate);
  assert.equal(await countEntries(), 1);
});

test("AC-01.3/A1: ranges sharing only the boundary day still count as duplicate", async () => {
  assert.equal((await register(validBody())).status, 201);
  const { status } = await register(validBody({ dateFrom: addDays(today, 6), dateTo: addDays(today, 8) }));
  assert.equal(status, 409);
});

test("AC-01.3/A1: a non-overlapping range with the same doctor is allowed", async () => {
  assert.equal((await register(validBody())).status, 201);
  const { status } = await register(validBody({ dateFrom: addDays(today, 7), dateTo: addDays(today, 13) }));
  assert.equal(status, 201);
  assert.equal(await countEntries(), 2);
});

test("AC-01.3: two concurrent identical registrations → exactly one succeeds", async () => {
  const results = await Promise.all([register(validBody()), register(validBody())]);
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409]);
  assert.equal(await countEntries(), 1);
});

test("AC-01.3: another patient can wait for the same doctor", async () => {
  assert.equal((await register(validBody())).status, 201);
  assert.equal((await register(validBody(), PATIENT_2)).status, 201);
});

// ---------- AC-01.4 Invalid data (A2, A4) ----------

test("AC-01.4: dateTo before dateFrom → 400, nothing created", async () => {
  const { status, body } = await register(validBody({ dateFrom: addDays(today, 5), dateTo: addDays(today, 1) }));
  assert.equal(status, 400);
  assert.equal(body.error, MESSAGES.invalidRange);
  assert.equal(await countEntries(), 0);
});

test("A2: end date in the past → 400 Ngày kết thúc đã qua", async () => {
  const { status, body } = await register(validBody({ dateFrom: addDays(today, -3), dateTo: addDays(today, -1) }));
  assert.equal(status, 400);
  assert.equal(body.error, MESSAGES.rangeEndsInPast);
  assert.equal(await countEntries(), 0);
});

test("A2: start date in the past but end date today or later is accepted", async () => {
  const { status, body } = await register(validBody({ dateFrom: addDays(today, -2), dateTo: today }));
  assert.equal(status, 201);
  assert.equal(body.data.dateFrom, addDays(today, -2));
});

test("A4: a range longer than one week → 400", async () => {
  const { status, body } = await register(validBody({ dateTo: addDays(today, 7) }));
  assert.equal(status, 400);
  assert.equal(body.error, "Khoảng ngày chờ tối đa 7 ngày");
  assert.equal(await countEntries(), 0);
});

test("AC-01.4: impossible calendar date → 400", async () => {
  const { status } = await register(validBody({ dateTo: "2031-02-30" }));
  assert.equal(status, 400);
});

test("AC-01.4: unknown doctor → 404 Không tìm thấy bác sĩ", async () => {
  const { status, body } = await register(validBody({ doctorId: 9999 }));
  assert.equal(status, 404);
  assert.equal(body.error, MESSAGES.doctorNotFound);
  assert.equal(await countEntries(), 0);
});

test("AC-01.4: missing fields / bad type → 400", async () => {
  assert.equal((await register({ dateFrom: today, dateTo: today })).status, 400);
  assert.equal((await register(validBody({ type: "video" }))).status, 400);
  assert.equal((await register({})).status, 400);
});

// ---------- AC-01.5 Limit ----------

test("AC-01.5: the 4th open entry is rejected and the limit is stated", async () => {
  for (const doctorId of [1, 2, 3]) {
    assert.equal((await register(validBody({ doctorId }))).status, 201);
  }
  const { status, body } = await register(validBody({ doctorId: 4 }));
  assert.equal(status, 409);
  assert.equal(body.error, "Đã đạt số mục chờ tối đa (3)");
  assert.equal(await countEntries(), 3);
});

test("AC-01.5: concurrent registrations cannot exceed the limit", async () => {
  for (const doctorId of [1, 2]) {
    assert.equal((await register(validBody({ doctorId }))).status, 201);
  }
  const results = await Promise.all([
    register(validBody({ doctorId: 3 })),
    register(validBody({ doctorId: 4 })),
    register(validBody({ doctorId: 5 })),
  ]);
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 2);
  assert.equal(await countEntries(), 3);
});

test("AC-01.5: a removed entry frees a slot under the limit", async () => {
  const ids = [];
  for (const doctorId of [1, 2, 3]) ids.push((await register(validBody({ doctorId }))).body.data.id);
  await srv.request(`/api/waitlist/${ids[0]}/cancel`, { method: "POST", userId: PATIENT_1 });
  assert.equal((await register(validBody({ doctorId: 4 }))).status, 201);
});

// ---------- AC-01.6 Authorization ----------

test("AC-01.6: staff cannot use the patient waitlist API → 403", async () => {
  assert.equal((await register(validBody(), STAFF)).status, 403);
  assert.equal((await srv.request("/api/my-waitlist", { userId: STAFF })).status, 403);
  assert.equal(await countEntries(), 0);
});

test("AC-01.6: anonymous request → 401", async () => {
  const { status } = await srv.request("/api/waitlist", { method: "POST", body: validBody() });
  assert.equal(status, 401);
});

// ---------- US-02 View & cancel ----------

test("US-02: my waitlist only shows my own entries", async () => {
  await register(validBody());
  await register(validBody({ doctorId: 2 }), PATIENT_2);
  const mine = (await srv.request("/api/my-waitlist", { userId: PATIENT_2 })).body.data;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].patientId, 2);
});

test("US-02: owner cancels an entry → 'removed' with closedAt; can register again", async () => {
  const id = (await register(validBody())).body.data.id;
  const { status, body } = await srv.request(`/api/waitlist/${id}/cancel`, { method: "POST", userId: PATIENT_1 });
  assert.equal(status, 200);
  assert.equal(body.data.status, "removed");
  assert.ok(body.data.closedAt);
  assert.equal((await register(validBody())).status, 201);
});

test("US-02: cancelling twice → 409 Mục chờ đã kết thúc", async () => {
  const id = (await register(validBody())).body.data.id;
  await srv.request(`/api/waitlist/${id}/cancel`, { method: "POST", userId: PATIENT_1 });
  const { status, body } = await srv.request(`/api/waitlist/${id}/cancel`, { method: "POST", userId: PATIENT_1 });
  assert.equal(status, 409);
  assert.equal(body.error, "Mục chờ đã kết thúc");
});

test("US-02: cancelling someone else's entry → 403, entry unchanged", async () => {
  const id = (await register(validBody())).body.data.id;
  const { status } = await srv.request(`/api/waitlist/${id}/cancel`, { method: "POST", userId: PATIENT_2 });
  assert.equal(status, 403);
  const mine = (await srv.request("/api/my-waitlist", { userId: PATIENT_1 })).body.data;
  assert.equal(mine[0].status, "waiting");
});

test("US-02: cancelling a non-existent entry → 404", async () => {
  assert.equal((await srv.request("/api/waitlist/9999/cancel", { method: "POST", userId: PATIENT_1 })).status, 404);
  assert.equal((await srv.request("/api/waitlist/abc/cancel", { method: "POST", userId: PATIENT_1 })).status, 404);
});

test("US-02: cancelling an 'offered' entry also cancels its open offer", async () => {
  const id = (await register(validBody())).body.data.id;
  // Mô phỏng trạng thái do engine ghép (T04) tạo ra.
  await pool.query("update waitlist_entries set status = 'offered' where id = $1", [id]);
  const { rows } = await pool.query(
    `insert into slot_offers (entry_id, slot_id, patient_id, expires_at)
     values ($1, 1, 1, now() + interval '30 minutes') returning id`,
    [id],
  );

  const { status, body } = await srv.request(`/api/waitlist/${id}/cancel`, { method: "POST", userId: PATIENT_1 });
  assert.equal(status, 200);
  assert.equal(body.data.status, "removed");
  const offer = await pool.query("select status, resolved_by, reason from slot_offers where id = $1", [rows[0].id]);
  assert.equal(offer.rows[0].status, "cancelled");
  assert.equal(offer.rows[0].resolved_by, PATIENT_1);
  assert.ok(offer.rows[0].reason);
});

// ---------- Feature flag & non-regression ----------

test("WAITLIST_ENABLED=false: waitlist API answers 404 like an unknown route", async () => {
  process.env.WAITLIST_ENABLED = "false";
  const { status, body } = await register(validBody());
  assert.equal(status, 404);
  assert.equal(body.error, "Không tìm thấy API");
  assert.equal((await srv.request("/api/my-waitlist", { userId: PATIENT_1 })).status, 404);
  assert.equal(await countEntries(), 0);
});

test("registering does not change slots or appointments (no side effects on old flows)", async () => {
  const before = await pool.query("select id, status from slots order by id");
  await register(validBody({ currentAppointmentId: 1 }));
  const after = await pool.query("select id, status from slots order by id");
  assert.deepEqual(after.rows, before.rows);
  const booking = await srv.request("/api/appointments", { method: "POST", userId: PATIENT_1, body: { slotId: 1 } });
  assert.equal(booking.status, 201);
});
