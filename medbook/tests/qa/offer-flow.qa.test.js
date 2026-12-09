/**
 * QA vòng 2 — kiểm thử hộp đen qua HTTP cho T04–T09 (US-03..06).
 * Expected lấy từ doc/waitlist-api.md và AC, không lấy từ code.
 *
 * user 1, 3, 4, 5 = bệnh nhân · user 2 = nhân viên
 */
process.env.WAITLIST_ENABLED = "true";
delete process.env.OFFER_MIN_LEAD_MINUTES;
delete process.env.OFFER_TTL_MINUTES;
delete process.env.WAITLIST_MAX_MISSES;

const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestServer, dbToday, addDays, pool } = require("../helpers/testServer");

const AN = 1;
const STAFF = 2;
const LINH = 3;
const HUY = 4;
const NHI = 5;

const srv = createTestServer();
let day;

const get = (path, userId) => srv.request(path, { userId });
const post = (path, userId, body = {}) => srv.request(path, { method: "POST", userId, body });
const put = (path, userId, body) => srv.request(path, { method: "PUT", userId, body });
const join = (userId) => post("/api/waitlist", userId, { doctorId: 1, dateFrom: day, dateTo: day });
const myOffers = async (userId) =>
  (await get("/api/my-offers", userId)).body.data.filter((o) => o.status === "offered");
const myAppointments = async (userId) =>
  (await get("/api/my-appointments", userId)).body.data.filter((a) => a.date === day && a.status !== "cancelled");

async function addSlot(startTime = "10:00", endTime = "10:30") {
  const response = await post("/api/slots", STAFF, { doctorId: 1, date: day, startTime, endTime });
  assert.equal(response.status, 201);
  return response.body.data.id;
}

async function count(sqlText, params) {
  return (await pool.query(sqlText, params)).rows.length;
}

test.before(async () => {
  await srv.start();
  day = addDays(await dbToday(), 4);
});
test.beforeEach(async () => srv.reset());
test.after(async () => srv.stop());

test("QA2-01 E2E: tạo slot → đề xuất → chấp nhận → nhân viên xác nhận", async () => {
  assert.equal((await join(LINH)).status, 201);
  const slot = await addSlot();
  const [offer] = await myOffers(LINH);
  assert.equal(offer.slotId, slot);

  const accepted = await post(`/api/offers/${offer.id}/accept`, LINH);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.status, "booked");
  assert.equal((await post(`/api/appointments/${accepted.body.data.id}/confirm`, STAFF)).status, 200);
  assert.equal((await get("/api/my-waitlist", LINH)).body.data[0].status, "fulfilled");
  const staffNotes = (await get("/api/notifications", STAFF)).body.data;
  assert.ok(staffNotes.some((n) => n.kind === "offer_accepted"));
});

test("QA2-02 đồng thời: accept và decline cùng một offer → đúng một thành công", async () => {
  await join(LINH);
  await addSlot();
  const [offer] = await myOffers(LINH);
  const results = await Promise.all([
    post(`/api/offers/${offer.id}/accept`, LINH),
    post(`/api/offers/${offer.id}/decline`, LINH),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const booked = await myAppointments(LINH);
  assert.equal(booked.length, results[0].status === 200 ? 1 : 0);
});

test("QA2-03 đồng thời: 5 lần accept song song → đúng một lịch", async () => {
  await join(LINH);
  await addSlot();
  const [offer] = await myOffers(LINH);
  const results = await Promise.all(Array.from({ length: 5 }, () => post(`/api/offers/${offer.id}/accept`, LINH)));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 4);
  assert.equal((await myAppointments(LINH)).length, 1);
});

test("QA2-04 đồng thời: nhân viên chặn slot đúng lúc bệnh nhân accept → dữ liệu nhất quán", async () => {
  await join(LINH);
  const slot = await addSlot();
  const [offer] = await myOffers(LINH);
  const [accept, block] = await Promise.all([
    post(`/api/offers/${offer.id}/accept`, LINH),
    put(`/api/slots/${slot}`, STAFF, { status: "booked" }),
  ]);
  assert.ok([200, 409].includes(accept.status), `accept ${accept.status}`);
  assert.equal(block.status, 200);
  assert.equal((await myAppointments(LINH)).length, accept.status === 200 ? 1 : 0);
  assert.equal(await count("select 1 from slot_offers where status = 'offered'"), 0);
});

test("QA2-05 đồng thời: tạo 3 slot cùng lúc, 1 người chờ → đúng một đề xuất mở", async () => {
  await join(LINH);
  await Promise.all([addSlot("09:00", "09:30"), addSlot("10:00", "10:30"), addSlot("11:00", "11:30")]);
  assert.equal((await myOffers(LINH)).length, 1);
});

test("QA2-06 đồng thời: 3 người đăng ký cùng lúc, 1 slot trống → đúng một đề xuất", async () => {
  const slot = await addSlot();
  const results = await Promise.all([join(LINH), join(HUY), join(NHI)]);
  assert.deepEqual(results.map((r) => r.status), [201, 201, 201]);
  assert.equal(await count("select 1 from slot_offers where slot_id = $1 and status = 'offered'", [slot]), 1);
});

test("QA2-07 đồng thời: bệnh nhân khác đặt trực tiếp slot đang giữ → luôn 409", async () => {
  await join(LINH);
  const slot = await addSlot();
  const results = await Promise.all([AN, HUY, NHI].map((u) => post("/api/appointments", u, { slotId: slot })));
  assert.deepEqual(results.map((r) => r.status), [409, 409, 409]);
});

test("QA2-08 phân quyền: staff/ẩn danh/người khác không thao tác được offer và thông báo", async () => {
  await join(LINH);
  await addSlot();
  const [offer] = await myOffers(LINH);
  assert.equal((await get("/api/my-offers", STAFF)).status, 403);
  assert.equal((await get("/api/my-offers")).status, 401);
  assert.equal((await post(`/api/offers/${offer.id}/accept`, STAFF)).status, 403);
  assert.equal((await post(`/api/offers/${offer.id}/accept`, HUY)).status, 403);
  assert.equal((await post(`/api/offers/${offer.id}/decline`, HUY)).status, 403);
  const [note] = (await get("/api/notifications", LINH)).body.data;
  assert.equal((await post(`/api/notifications/${note.id}/read`, HUY)).status, 403);
  assert.equal((await myOffers(LINH)).length, 1);
});

test("QA2-09 id lạ trên API mới → 404, không 500", async () => {
  for (const id of ["abc", "1abc", "1.5", "99999999999", "-1"]) {
    assert.equal((await post(`/api/offers/${id}/accept`, LINH)).status, 404, `accept ${id}`);
    assert.equal((await post(`/api/offers/${id}/decline`, LINH)).status, 404, `decline ${id}`);
    assert.equal((await post(`/api/notifications/${id}/read`, LINH)).status, 404, `read ${id}`);
  }
});

test("QA2-10 thông báo không chứa dữ liệu y tế (SR-02)", async () => {
  await join(LINH);
  await addSlot();
  const notes = (await get("/api/notifications", LINH)).body.data;
  assert.ok(notes.length > 0);
  for (const note of notes) assert.doesNotMatch(note.message, /Tim mạch|chẩn đoán|triệu chứng/i);
});
