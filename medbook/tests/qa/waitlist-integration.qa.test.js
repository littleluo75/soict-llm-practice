/**
 * WB-3 Activity 2 — QA: Integration Testing (API + PostgreSQL thật + các luồng cũ).
 * Kiểm tra điểm tích hợp giữa waitlist (T01–T03) với auth demo, lịch hẹn, slot và tính đồng thời.
 * Expected result theo doc/waitlist-api.md, AC-01.x, US-02 và Business Rules hiện có.
 */
process.env.WAITLIST_ENABLED = "true";
delete process.env.WAITLIST_MAX_OPEN_ENTRIES;
delete process.env.WAITLIST_MAX_RANGE_DAYS;
// Bộ QA này thuộc phạm vi T01–T03: ngưỡng rất lớn để engine ghép không tạo offer.
// Ghép slot và offer (T04–T07) được kiểm ở tests/offer.test.js.
process.env.OFFER_MIN_LEAD_MINUTES = "5256000";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestServer, dbToday, addDays, pool } = require("../helpers/testServer");

const PATIENT_1 = 1; // patientId 1 — appointment 1 'booked', slot 2, bác sĩ 1
const STAFF = 2;
const PATIENT_2 = 3; // patientId 2 — appointment 2 'confirmed', slot 7, bác sĩ 4

const srv = createTestServer();
let today;

const post = (path, body, userId = PATIENT_1) => srv.request(path, { method: "POST", userId, body });
const register = (body, userId = PATIENT_1) => post("/api/waitlist", body, userId);
const body7 = (o = {}) => ({ doctorId: 1, dateFrom: today, dateTo: addDays(today, 6), ...o });

test.before(async () => {
  await srv.start();
  today = await dbToday();
});
test.beforeEach(async () => {
  process.env.WAITLIST_ENABLED = "true";
  await srv.reset();
});
test.after(async () => srv.stop());

test("INT-01 [E2E-API US-01/US-02] login demo → tìm bác sĩ → đăng ký chờ → xem → rút → đăng ký lại", async () => {
  const login = await srv.request("/api/demo-login", {
    method: "POST", body: { email: "an@medbook.local", password: "demo123" },
  });
  assert.equal(login.status, 200);
  const userId = login.body.data.user.id;

  const doctors = await srv.request("/api/doctors", { userId });
  assert.equal(doctors.status, 200);
  const doctorId = doctors.body.data[0].id;

  const created = await register(body7({ doctorId, currentAppointmentId: doctorId === 1 ? 1 : undefined }), userId);
  assert.equal(created.status, 201);

  const mine = await srv.request("/api/my-waitlist", { userId });
  assert.equal(mine.body.data.length, 1);

  const cancelled = await post(`/api/waitlist/${created.body.data.id}/cancel`, {}, userId);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.status, "removed");
  assert.ok(cancelled.body.data.closedAt);

  assert.equal((await register(body7({ doctorId }), userId)).status, 201);
});

test("INT-02 [AC-01.2 + luồng xác nhận] lịch 'confirmed' (staff đã xác nhận) vẫn liên kết được", async () => {
  const r = await register(body7({ doctorId: 4, currentAppointmentId: 2 }), PATIENT_2);
  assert.equal(r.status, 201);
  assert.equal(r.body.data.currentAppointmentId, 2);
  const appt = await pool.query("select status from appointments where id = 2");
  assert.equal(appt.rows[0].status, "confirmed");
});

test("INT-03 [AC-01.2 + luồng xác nhận] staff confirm lịch 1 sau khi đã liên kết → không ảnh hưởng mục chờ", async () => {
  const r = await register(body7({ currentAppointmentId: 1 }));
  assert.equal(r.status, 201);
  assert.equal((await post("/api/appointments/1/confirm", {}, STAFF)).status, 200);
  const mine = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(mine.body.data[0].status, "waiting");
  assert.equal(mine.body.data[0].currentAppointmentId, 1);
});

test("INT-04 [AC-03.9] hủy lịch đã liên kết → mục chờ vẫn 'waiting', bỏ liên kết lịch đã hủy", async () => {
  const r = await register(body7({ currentAppointmentId: 1 }));
  assert.equal((await post("/api/appointments/1/cancel", {})).status, 200);
  const mine = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(mine.body.data[0].id, r.body.data.id);
  assert.equal(mine.body.data[0].status, "waiting");
  assert.equal(mine.body.data[0].currentAppointmentId, null);
});

test("INT-05 [US-06 / AC-06.1] slot trống do hủy lịch sinh một offer cho người đang chờ", async () => {
  await pool.query("update slots set date = current_date + 3 where id = 2");
  await register(body7({ doctorId: 1 }), PATIENT_2); // bệnh nhân 2 chờ bác sĩ 1
  process.env.OFFER_MIN_LEAD_MINUTES = "120";
  try {
    assert.equal((await post("/api/appointments/1/cancel", {})).status, 200); // slot 2 trống
  } finally {
    process.env.OFFER_MIN_LEAD_MINUTES = "5256000";
  }
  const offers = await pool.query("select slot_id, patient_id, status from slot_offers");
  assert.deepEqual(offers.rows, [{ slot_id: 2, patient_id: 2, status: "offered" }]);
  const slot = await pool.query("select status from slots where id = 2");
  assert.equal(slot.rows[0].status, "available");
});

test("INT-06 [luồng đặt lịch cũ] đang chờ bác sĩ 1 vẫn đặt trực tiếp slot trống của bác sĩ 1 được", async () => {
  await register(body7());
  const booking = await post("/api/appointments", { slotId: 1, type: "in_person" });
  assert.equal(booking.status, 201);
  const mine = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(mine.body.data[0].status, "waiting"); // xem OQ-QA-02
});

test("INT-07 [AC-01.5 đồng thời] 10 đăng ký song song, khoảng ngày rời nhau → đúng 3 thành công", async () => {
  const reqs = Array.from({ length: 10 }, (_, i) =>
    register({ doctorId: (i % 6) + 1, dateFrom: addDays(today, i * 8), dateTo: addDays(today, i * 8) }));
  const res = await Promise.all(reqs);
  const ok = res.filter((r) => r.status === 201).length;
  const limited = res.filter((r) => r.status === 409).length;
  assert.equal(ok, 3);
  assert.equal(limited, 7);
  const db = await pool.query("select count(*)::int as c from waitlist_entries where patient_id = 1");
  assert.equal(db.rows[0].c, 3);
});

test("INT-08 [US-02 đồng thời] 2 lệnh rút cùng một mục gửi song song → một 200, một 409", async () => {
  const id = (await register(body7())).body.data.id;
  const res = await Promise.all([post(`/api/waitlist/${id}/cancel`, {}), post(`/api/waitlist/${id}/cancel`, {})]);
  assert.deepEqual(res.map((r) => r.status).sort(), [200, 409]);
});

test("INT-09 [AC-01.3 đồng thời] 2 bệnh nhân khác nhau đăng ký song song cùng bác sĩ → cả hai 201", async () => {
  const res = await Promise.all([register(body7(), PATIENT_1), register(body7(), PATIENT_2)]);
  assert.deepEqual(res.map((r) => r.status), [201, 201]);
});

test("INT-10 [Data integrity] exclusion constraint chặn trùng ngay cả khi ghi thẳng DB", async () => {
  await register(body7());
  await assert.rejects(
    pool.query(
      `insert into waitlist_entries (patient_id, doctor_id, date_from, date_to)
       values (1, 1, $1::date + 2, $1::date + 3)`, [today]),
    (err) => err.code === "23P01",
  );
});

test("INT-11 [Regression] đăng ký/rút waitlist không đổi slots, appointments; /api/slots/available vẫn đúng", async () => {
  const before = await pool.query("select id, status from slots order by id");
  const apptBefore = await pool.query("select id, status from appointments order by id");
  const id = (await register(body7({ currentAppointmentId: 1 }))).body.data.id;
  await post(`/api/waitlist/${id}/cancel`, {});
  assert.deepEqual((await pool.query("select id, status from slots order by id")).rows, before.rows);
  assert.deepEqual((await pool.query("select id, status from appointments order by id")).rows, apptBefore.rows);
  const avail = await srv.request(`/api/slots/available?date=${today}`, { userId: PATIENT_1 });
  assert.equal(avail.status, 200);
});

test("INT-12 [Migration] chạy lại migrate trên DB đã có dữ liệu waitlist → không lỗi, dữ liệu giữ nguyên", async () => {
  await register(body7());
  const { migrate } = require("../../src/db/migrate");
  await migrate();
  const mine = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(mine.body.data.length, 1);
});
