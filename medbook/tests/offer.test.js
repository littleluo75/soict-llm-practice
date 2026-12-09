/**
 * T04–T08 — ghép slot, offer, chấp nhận/từ chối, hết hạn, thông báo (US-03..06, AC-01.7).
 * HTTP thật + PostgreSQL thật. Slot dùng trong test đặt ở các ngày tương lai để không phụ thuộc giờ chạy.
 *
 * user 1 = patient 1 (lịch 1, slot 2, bác sĩ 1) · user 3 = patient 2 · user 4 = patient 3
 * user 5 = patient 4 · user 2 = staff
 */
process.env.WAITLIST_ENABLED = "true";
delete process.env.WAITLIST_MAX_OPEN_ENTRIES;
delete process.env.WAITLIST_MAX_RANGE_DAYS;
delete process.env.OFFER_MIN_LEAD_MINUTES;
delete process.env.OFFER_TTL_MINUTES;
delete process.env.WAITLIST_MAX_MISSES;

const test = require("node:test");
const assert = require("node:assert/strict");
const { createTestServer, dbToday, addDays, pool } = require("./helpers/testServer");
const { runSweepOnce } = require("../src/services/offerSweeper");
const { MESSAGES } = require("../src/services/offerService");

const AN = 1;
const STAFF = 2;
const LINH = 3;
const HUY = 4;
const NHI = 5;

const srv = createTestServer();
let today;
let day; // ngày dùng để ghép, cách hôm nay 3 ngày

const get = (path, userId) => srv.request(path, { userId });
const post = (path, userId, body = {}) => srv.request(path, { method: "POST", userId, body });
const put = (path, userId, body) => srv.request(path, { method: "PUT", userId, body });

async function sql(text, params) {
  return (await pool.query(text, params)).rows;
}

function join(userId, overrides = {}) {
  return post("/api/waitlist", userId, { doctorId: 1, dateFrom: day, dateTo: day, ...overrides });
}

async function addSlot(startTime = "10:00", endTime = "10:30", doctorId = 1) {
  const response = await post("/api/slots", STAFF, { doctorId, date: day, startTime, endTime });
  assert.equal(response.status, 201);
  return response.body.data.id;
}

const offers = () => sql("select id, slot_id, patient_id, status from slot_offers order by id");
const openOffer = async (userId) =>
  (await get("/api/my-offers", userId)).body.data.find((o) => o.status === "offered");
const entryOf = async (userId) => (await get("/api/my-waitlist", userId)).body.data[0];
const slotStatus = async (id) => (await sql("select status from slots where id = $1", [id]))[0].status;
const makeDue = () => pool.query("update slot_offers set expires_at = now() - interval '1 second' where status = 'offered'");
const kinds = async (userId) => (await get("/api/notifications", userId)).body.data.map((n) => n.kind);

test.before(async () => {
  await srv.start();
  today = await dbToday();
  day = addDays(today, 3);
});
test.beforeEach(async () => {
  process.env.WAITLIST_ENABLED = "true";
  await srv.reset();
});
test.after(async () => srv.stop());

// ---------- US-06: ghép ----------

test("AC-06.1: slot giải phóng → một offer cho người đăng ký trước, có hạn và thông báo", async () => {
  const slot = await addSlot();
  assert.equal((await post("/api/appointments", AN, { slotId: slot })).status, 201);
  await join(LINH);
  await join(HUY);
  const booked = (await get("/api/my-appointments", AN)).body.data.find((a) => a.slotId === slot);
  assert.equal((await post(`/api/appointments/${booked.id}/cancel`, AN)).status, 200);

  const offer = await openOffer(LINH);
  assert.equal(offer.slotId, slot);
  const minutes = (new Date(offer.expiresAt) - Date.now()) / 60000;
  assert.ok(minutes > 14 && minutes <= 15.1, `hạn mặc định 15 phút, thực tế ${minutes}`);
  assert.equal(await openOffer(HUY), undefined);
  assert.equal((await entryOf(LINH)).status, "offered");
  assert.deepEqual(await kinds(LINH), ["offer_created"]);
  assert.equal(await slotStatus(slot), "available");
});

test("AC-06.9 + AC-06.11: nhân viên tạo slot mới → offer; slot đang giữ bị ẩn và không được đếm", async () => {
  await join(LINH);
  const before = (await get("/api/doctors", AN)).body.data.find((d) => d.id === 1).availableSlots;
  const slot = await addSlot();
  assert.equal((await openOffer(LINH)).slotId, slot);
  const after = (await get("/api/doctors", AN)).body.data.find((d) => d.id === 1).availableSlots;
  assert.equal(after, before);
  for (const path of ["/api/slots/available", "/api/doctors/1/slots"]) {
    assert.ok(!(await get(path, AN)).body.data.some((s) => s.id === slot), path);
  }
});

test("AC-06.6: đặt trực tiếp slot đang giữ → 409, không tạo lịch", async () => {
  await join(LINH);
  const slot = await addSlot();
  const response = await post("/api/appointments", AN, { slotId: slot });
  assert.equal(response.status, 409);
  assert.equal(response.body.error, MESSAGES.held);
  assert.equal((await sql("select 1 from appointments where slot_id = $1", [slot])).length, 0);
});

test("AC-06.2 / BR-02: người trùng giờ bị bỏ qua, đề xuất cho người kế tiếp", async () => {
  const other = await addSlot("10:00", "10:30", 2);
  assert.equal((await post("/api/appointments", LINH, { slotId: other })).status, 201);
  await join(LINH);
  await join(HUY);
  await addSlot("10:15", "10:45");
  assert.equal(await openOffer(LINH), undefined);
  assert.ok(await openOffer(HUY));
});

test("AC-06.3: không ai phù hợp → không có offer, đặt thường được, nhân viên được báo khi hủy lịch", async () => {
  const slot = await addSlot();
  assert.equal((await post("/api/appointments", AN, { slotId: slot })).status, 201);
  const mine = (await get("/api/my-appointments", AN)).body.data.find((a) => a.slotId === slot);
  await post(`/api/appointments/${mine.id}/cancel`, AN);
  assert.deepEqual(await offers(), []);
  assert.ok((await kinds(STAFF)).includes("slot_unclaimed"));
  assert.equal((await post("/api/appointments", HUY, { slotId: slot })).status, 201);
});

test("người vừa tự hủy không được đề xuất lại đúng slot đó", async () => {
  const slot = await addSlot();
  await post("/api/appointments", AN, { slotId: slot });
  await join(AN);
  const mine = (await get("/api/my-appointments", AN)).body.data.find((a) => a.slotId === slot);
  await post(`/api/appointments/${mine.id}/cancel`, AN);
  assert.deepEqual(await offers(), []);
});

test("AC-06.7: một bệnh nhân chỉ giữ một offer mở; slot thứ hai đi cho người kế tiếp", async () => {
  await join(LINH);
  await join(HUY);
  const [a, b] = await Promise.all([addSlot("10:00", "10:30"), addSlot("11:00", "11:30")]);
  const rows = await offers();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((o) => o.patient_id).sort(), [2, 3]);
  assert.deepEqual(rows.map((o) => o.slot_id).sort((x, y) => x - y), [a, b].sort((x, y) => x - y));
});

test("AC-06.8: slot còn dưới ngưỡng tối thiểu → không tạo offer", async () => {
  process.env.OFFER_MIN_LEAD_MINUTES = String(10 * 24 * 60);
  try {
    await join(LINH);
    await addSlot();
    assert.deepEqual(await offers(), []);
  } finally {
    delete process.env.OFFER_MIN_LEAD_MINUTES;
  }
});

test("AC-01.7: đăng ký khi đã có slot trống phù hợp → trả offer ngay (slot sớm nhất)", async () => {
  const late = await addSlot("15:00", "15:30");
  const early = await addSlot("09:00", "09:30");
  const response = await join(LINH);
  assert.equal(response.status, 201);
  assert.equal(response.body.data.status, "offered");
  assert.equal(response.body.data.offer.slotId, early);
  assert.notEqual(response.body.data.offer.slotId, late);
});

// ---------- US-03 / US-04 ----------

test("AC-03.1: chấp nhận → lịch mới, lịch cũ hủy, slot cũ được đề xuất tiếp", async () => {
  await sql("update slots set date = $1 where id = 2", [day]); // lịch 1 của An dời tới ngày ghép
  await join(AN, { currentAppointmentId: 1 });
  await join(LINH);
  const slot = await addSlot();
  const offer = await openOffer(AN);

  const response = await post(`/api/offers/${offer.id}/accept`, AN);
  assert.equal(response.status, 200);
  assert.equal(response.body.data.slotId, slot);
  assert.equal(response.body.data.status, "booked");
  assert.equal(await slotStatus(slot), "booked");
  assert.equal((await sql("select status from appointments where id = 1"))[0].status, "cancelled");
  assert.equal((await entryOf(AN)).status, "fulfilled");
  assert.equal((await openOffer(LINH)).slotId, 2, "slot cũ chuyển cho người chờ kế tiếp");
  assert.ok((await kinds(AN)).includes("offer_accepted"));
  assert.ok((await kinds(STAFF)).includes("offer_accepted"));
});

test("AC-03.2: chưa có lịch cũ → chỉ tạo lịch mới", async () => {
  await join(LINH, { type: "online" });
  await addSlot();
  const response = await post(`/api/offers/${(await openOffer(LINH)).id}/accept`, LINH);
  assert.equal(response.status, 200);
  assert.equal(response.body.data.type, "online");
  assert.equal((await sql("select status from appointments where id = 1"))[0].status, "booked");
});

test("AC-03.3 / AC-06.4: từ chối → chuyển người kế tiếp, người từ chối giữ chỗ và không nhận lại slot", async () => {
  await join(LINH);
  await join(HUY);
  const slot = await addSlot();
  const response = await post(`/api/offers/${(await openOffer(LINH)).id}/decline`, LINH);
  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "declined");
  assert.equal((await entryOf(LINH)).status, "waiting");
  assert.equal((await openOffer(HUY)).slotId, slot);
  await post(`/api/offers/${(await openOffer(HUY)).id}/decline`, HUY);
  assert.equal(await openOffer(LINH), undefined);
});

test("AC-03.4: chấp nhận sau hạn → 409, không tạo lịch, chuyển người kế tiếp", async () => {
  await join(LINH);
  await join(HUY);
  const slot = await addSlot();
  const offer = await openOffer(LINH);
  await makeDue();
  const response = await post(`/api/offers/${offer.id}/accept`, LINH);
  assert.equal(response.status, 409);
  assert.equal(response.body.error, MESSAGES.expired);
  assert.equal((await sql("select 1 from appointments where slot_id = $1", [slot])).length, 0);
  assert.equal((await openOffer(HUY)).slotId, slot);
});

test("AC-03.5 / AC-06.12: nhân viên chặn slot → offer unavailable, accept trả 409", async () => {
  await join(LINH);
  const slot = await addSlot();
  const offer = await openOffer(LINH);
  assert.equal((await put(`/api/slots/${slot}`, STAFF, { status: "booked" })).status, 200);
  assert.equal((await offers())[0].status, "unavailable");
  assert.equal((await entryOf(LINH)).status, "waiting");
  assert.ok((await kinds(LINH)).includes("offer_unavailable"));
  const response = await post(`/api/offers/${offer.id}/accept`, LINH);
  assert.equal(response.status, 409);
  assert.equal(response.body.error, MESSAGES.unavailable);
});

test("AC-06.10: mở lại slot → ghép người chờ", async () => {
  const slot = await addSlot();
  await put(`/api/slots/${slot}`, STAFF, { status: "booked" });
  await join(LINH);
  assert.equal(await openOffer(LINH), undefined);
  assert.equal((await put(`/api/slots/${slot}`, STAFF, { status: "available" })).status, 200);
  assert.equal((await openOffer(LINH)).slotId, slot);
});

test("AC-06.13: đổi giờ slot đang có offer → 409, giờ giữ nguyên", async () => {
  await join(LINH);
  const slot = await addSlot();
  assert.equal((await put(`/api/slots/${slot}`, STAFF, { startTime: "12:00" })).status, 409);
  const [row] = await sql("select to_char(start_time, 'HH24:MI') as t from slots where id = $1", [slot]);
  assert.equal(row.t, "10:00");
});

test("AC-03.6: offer của người khác 403, id sai 404, đã xử lý 409", async () => {
  await join(LINH);
  await addSlot();
  const offer = await openOffer(LINH);
  assert.equal((await post(`/api/offers/${offer.id}/accept`, HUY)).status, 403);
  assert.equal((await post(`/api/offers/${offer.id}/decline`, HUY)).status, 403);
  for (const id of ["999999", "abc", "1abc", "99999999999"]) {
    assert.equal((await post(`/api/offers/${id}/accept`, LINH)).status, 404, id);
  }
  assert.equal((await post(`/api/offers/${offer.id}/accept`, STAFF)).status, 403);
  await post(`/api/offers/${offer.id}/decline`, LINH);
  const again = await post(`/api/offers/${offer.id}/accept`, LINH);
  assert.equal(again.status, 409);
  assert.equal(again.body.error, MESSAGES.resolved);
});

test("AC-03.7: lỗi giữa giao dịch accept → hoàn tác toàn bộ, lịch cũ không mất", async () => {
  await sql("update slots set date = $1 where id = 2", [day]);
  await join(AN, { currentAppointmentId: 1 });
  const slot = await addSlot();
  const offer = await openOffer(AN);
  await pool.query(`
    create or replace function fail_accept() returns trigger language plpgsql as
    $$ begin if new.status = 'accepted' then raise exception 'boom'; end if; return new; end $$;
    create trigger fail_accept before update on slot_offers for each row execute function fail_accept();`);
  try {
    const response = await post(`/api/offers/${offer.id}/accept`, AN);
    assert.equal(response.status, 500);
    assert.equal(response.body.error, "Lỗi máy chủ", "DEF-03: không lộ lỗi nội bộ");
  } finally {
    await pool.query("drop trigger fail_accept on slot_offers; drop function fail_accept();");
  }
  assert.equal(await slotStatus(slot), "available");
  assert.equal((await sql("select 1 from appointments where slot_id = $1", [slot])).length, 0);
  assert.equal((await sql("select status from appointments where id = 1"))[0].status, "booked");
  assert.equal((await openOffer(AN)).id, offer.id);
});

test("AC-03.8 / S1: bấm chấp nhận hai lần cùng lúc → đúng một lịch", async () => {
  await join(LINH);
  const slot = await addSlot();
  const offer = await openOffer(LINH);
  const results = await Promise.all([1, 2].map(() => post(`/api/offers/${offer.id}/accept`, LINH)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await sql("select 1 from appointments where slot_id = $1", [slot])).length, 1);
});

test("AC-03.9: hủy lịch gốc khi đang có offer → offer còn hiệu lực, chỉ tạo lịch mới", async () => {
  await sql("update slots set date = $1 where id = 2", [day]);
  await join(AN, { currentAppointmentId: 1 });
  await addSlot();
  const offer = await openOffer(AN);
  await post("/api/appointments/1/cancel", AN);
  assert.equal((await entryOf(AN)).currentAppointmentId, null);
  assert.equal((await post(`/api/offers/${offer.id}/accept`, AN)).status, 200);
});

test("overlap lúc accept (đặt thêm lịch sau khi nhận offer) → 409, offer còn mở", async () => {
  await join(LINH);
  await addSlot();
  const other = await addSlot("10:00", "10:30", 2);
  await post("/api/appointments", LINH, { slotId: other });
  const offer = await openOffer(LINH);
  const response = await post(`/api/offers/${offer.id}/accept`, LINH);
  assert.equal(response.status, 409);
  assert.equal(response.body.error, MESSAGES.overlap);
  assert.equal((await openOffer(LINH)).id, offer.id);
});

test("US-02: rút mục chờ đang có offer → offer cancelled, slot chuyển người kế tiếp", async () => {
  await join(LINH);
  await join(HUY);
  const slot = await addSlot();
  const entry = await entryOf(LINH);
  assert.equal((await post(`/api/waitlist/${entry.id}/cancel`, LINH)).status, 200);
  assert.equal((await openOffer(HUY)).slotId, slot);
});

// ---------- T07: hết hạn ----------

test("AC-06.5: sweeper chuyển offer quá hạn sang người kế tiếp; bỏ lỡ 2 lần thì gỡ", async () => {
  await join(LINH);
  await join(HUY);
  const first = await addSlot("10:00", "10:30");
  await makeDue();
  assert.equal((await runSweepOnce()).expiredOffers, 1);
  assert.equal((await entryOf(LINH)).status, "waiting");
  assert.equal((await openOffer(HUY)).slotId, first);
  assert.ok((await kinds(LINH)).includes("offer_expired"));

  await addSlot("11:00", "11:30");
  await makeDue();
  assert.equal((await runSweepOnce()).expiredOffers, 2);
  assert.equal((await entryOf(LINH)).status, "removed");
});

test("sweeper: mục chờ đã qua ngày mong muốn → expired", async () => {
  await join(NHI);
  await sql("update waitlist_entries set date_from = current_date - 5, date_to = current_date - 1");
  assert.equal((await runSweepOnce()).expiredEntries, 1);
  assert.equal((await entryOf(NHI)).status, "expired");
});

// ---------- US-05 + cờ tính năng ----------

test("US-05: chỉ thấy và đánh dấu đọc thông báo của mình", async () => {
  await join(LINH);
  await addSlot();
  const [note] = (await get("/api/notifications?unread=true", LINH)).body.data;
  assert.equal((await get("/api/notifications", HUY)).body.data.length, 0);
  assert.equal((await post(`/api/notifications/${note.id}/read`, HUY)).status, 403);
  assert.equal((await post("/api/notifications/999999/read", LINH)).status, 404);
  const read = await post(`/api/notifications/${note.id}/read`, LINH);
  assert.equal(read.status, 200);
  assert.ok(read.body.data.readAt);
  assert.equal((await get("/api/notifications?unread=true", LINH)).body.data.length, 0);
});

test("cờ tắt: API mới trả 404, không ghép, đặt/hủy lịch như cũ", async () => {
  await join(LINH);
  process.env.WAITLIST_ENABLED = "false";
  const slot = await addSlot();
  assert.deepEqual(await offers(), []);
  for (const path of ["/api/my-offers", "/api/notifications"]) {
    assert.equal((await get(path, LINH)).status, 404);
  }
  assert.equal((await post("/api/appointments", AN, { slotId: slot })).status, 201);
});

// ---------- DEF-01 ----------

test("DEF-01: id có ký tự lạ không được hiểu thành số", async () => {
  assert.equal((await get("/api/me", "1abc")).status, 401);
  assert.equal((await post("/api/appointments/1abc/cancel", AN)).status, 404);
  assert.equal((await post("/api/appointments", AN, { slotId: "1x" })).status, 404);
});
