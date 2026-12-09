/**
 * WB-3 Activity 2 — QA: API Testing (hộp đen) cho API danh sách chờ (T01–T03).
 * Expected result lấy từ doc/waitlist-api.md (api-specification) và AC-01.x / US-02,
 * KHÔNG lấy từ code. Test fail = defect (xem Day03/activity2-qa/test-execution-report.md).
 *
 * Chạy:  DATABASE_URL=postgres://.../medbook_qa node --test --test-concurrency=1 tests/qa/
 * Bộ này không nằm trong `npm test` (glob tests/*.test.js) để không làm đỏ CI khi còn defect mở.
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

const PATIENT_1 = 1; // patientId 1, appointment 1 (booked, bác sĩ 1)
const STAFF = 2;

const srv = createTestServer();
let today;

const post = (path, body, userId = PATIENT_1) => srv.request(path, { method: "POST", userId, body });
const register = (body, userId) => post("/api/waitlist", body, userId);
const body7 = (o = {}) => ({ doctorId: 1, dateFrom: today, dateTo: addDays(today, 6), ...o });

async function countEntries() {
  const { rows } = await pool.query("select count(*)::int as c from waitlist_entries");
  return rows[0].c;
}


test.before(async () => {
  await srv.start();
  today = await dbToday();
});
test.beforeEach(async () => {
  process.env.WAITLIST_ENABLED = "true";
  await srv.reset();
});
test.after(async () => srv.stop());

// ---------------- Hợp đồng response ----------------

test("API-01 [AC-01.1] POST 201 trả đủ trường theo api-specification, offer = null", async () => {
  const { status, body } = await register(body7({ type: "in_person", currentAppointmentId: 1 }));
  assert.equal(status, 201);
  const e = body.data;
  for (const k of ["id", "patientId", "doctorId", "doctorName", "dateFrom", "dateTo", "type",
    "currentAppointmentId", "status", "createdAt", "closedAt", "offer"]) {
    assert.ok(k in e, `thiếu trường ${k}`);
  }
  assert.equal(e.status, "waiting");
  assert.equal(e.dateFrom, today);
  assert.equal(e.offer, null);
  assert.equal(e.closedAt, null);
});

test("API-02 [US-02] GET /my-waitlist sắp xếp mới nhất trước, envelope { data: [] }", async () => {
  await register(body7({ doctorId: 1 }));
  await register(body7({ doctorId: 2 }));
  const { status, body } = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(status, 200);
  assert.ok(Array.isArray(body.data));
  assert.deepEqual(body.data.map((e) => e.doctorId), [2, 1]);
});

// ---------------- Biên (BVA) ----------------

test("API-03 [A4] khoảng 1 ngày (from = to) hợp lệ; đúng 7 ngày hợp lệ; 8 ngày → 400", async () => {
  assert.equal((await register(body7({ dateTo: today }))).status, 201);
  assert.equal((await register(body7({ doctorId: 2 }))).status, 201);
  const r = await register(body7({ doctorId: 3, dateTo: addDays(today, 7) }));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, "Khoảng ngày chờ tối đa 7 ngày");
});

test("API-04 [A2] dateTo = hôm nay → 201; dateTo = hôm qua → 400 Ngày kết thúc đã qua", async () => {
  assert.equal((await register(body7({ dateFrom: addDays(today, -3), dateTo: today }))).status, 201);
  const r = await register(body7({ doctorId: 2, dateFrom: addDays(today, -3), dateTo: addDays(today, -1) }));
  assert.equal(r.status, 400);
  assert.equal(r.body.error, "Ngày kết thúc đã qua");
});

test("API-05 [AC-01.4] ngày 29/02 năm nhuận hợp lệ về định dạng, 29/02 năm thường bị từ chối", async () => {
  const bad = await register(body7({ dateFrom: "2027-02-29", dateTo: "2027-02-29" }));
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, "Ngày phải có dạng YYYY-MM-DD và là ngày có thật");
  const fmt = await register(body7({ dateFrom: "2028-02-29", dateTo: "2028-03-01" }));
  assert.equal(fmt.status, 201);
});

// ---------------- Validation đầu vào (robustness) ----------------

test("API-06 [AC-01.4] doctorId có ký tự lạ '1abc' → 400 doctorId không hợp lệ", async () => {
  const r = await register(body7({ doctorId: "1abc" }));
  assert.equal(r.status, 400, `thực tế ${r.status}`);
  assert.equal(await countEntries(), 0);
});

test("API-07 [AC-01.4] doctorId thập phân 1.5 → 400 doctorId không hợp lệ", async () => {
  const r = await register(body7({ doctorId: 1.5 }));
  assert.equal(r.status, 400, `thực tế ${r.status}`);
  assert.equal(await countEntries(), 0);
});

test("API-08 [AC-01.4] doctorId vượt int32 (3000000000) → 404/400, không được 500", async () => {
  const r = await register(body7({ doctorId: 3000000000 }));
  assert.ok([400, 404].includes(r.status), `thực tế ${r.status} ${JSON.stringify(r.body)}`);
});

test("API-09 [AC-01.2] currentAppointmentId vượt int32 → 404/400, không được 500", async () => {
  const r = await register(body7({ currentAppointmentId: 99999999999 }));
  assert.ok([400, 404].includes(r.status), `thực tế ${r.status} ${JSON.stringify(r.body)}`);
});

test("API-10 [US-02] cancel với id vượt int32 → 404 Không tìm thấy mục chờ, không được 500", async () => {
  const r = await post("/api/waitlist/99999999999/cancel", {});
  assert.equal(r.status, 404, `thực tế ${r.status} ${JSON.stringify(r.body)}`);
});

test("API-11 chuỗi kiểu SQL injection trong dateFrom → 400, DB không đổi", async () => {
  const r = await register(body7({ dateFrom: "2026-12-01'; drop table waitlist_entries;--" }));
  assert.equal(r.status, 400);
  assert.equal(await countEntries(), 0);
});

test("API-12 [AC-01.4] type rỗng được hiểu là 'loại nào cũng được' (type = null)", async () => {
  const r = await register(body7({ type: "" }));
  assert.equal(r.status, 201);
  assert.equal(r.body.data.type, null);
});

// ---------------- Phân quyền / bảo mật ----------------

test("API-13 [AC-01.6] header X-Demo-User-Id không hợp lệ / user không tồn tại → 401", async () => {
  assert.equal((await register(body7(), "abc")).status, 401);
  assert.equal((await register(body7(), 999)).status, 401);
  assert.equal(await countEntries(), 0);
});

test("API-14 [AC-01.6] staff không gọi được cả 3 endpoint → 403", async () => {
  assert.equal((await register(body7(), STAFF)).status, 403);
  assert.equal((await srv.request("/api/my-waitlist", { userId: STAFF })).status, 403);
  const id = (await register(body7())).body.data.id;
  assert.equal((await post(`/api/waitlist/${id}/cancel`, {}, STAFF)).status, 403);
});

test("API-15 [SR] patientId trong body bị bỏ qua: không thể đăng ký hộ người khác", async () => {
  const r = await register(body7({ patientId: 2 }));
  assert.equal(r.status, 201);
  assert.equal(r.body.data.patientId, 1);
});

test("API-16 [Feature flag] WAITLIST_ENABLED=false → cả 3 endpoint 404, kể cả cancel", async () => {
  const id = (await register(body7())).body.data.id;
  process.env.WAITLIST_ENABLED = "false";
  assert.equal((await register(body7({ doctorId: 2 }))).status, 404);
  assert.equal((await srv.request("/api/my-waitlist", { userId: PATIENT_1 })).status, 404);
  assert.equal((await post(`/api/waitlist/${id}/cancel`, {})).status, 404);
  process.env.WAITLIST_ENABLED = "true";
  const mine = await srv.request("/api/my-waitlist", { userId: PATIENT_1 });
  assert.equal(mine.body.data[0].status, "waiting"); // tắt cờ không làm mất dữ liệu
});
