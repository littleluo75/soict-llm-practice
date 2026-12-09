/**
 * T01 + T02 — schema waitlist và repository nền.
 * Kiểm tra hành vi ở mức dữ liệu: migration idempotent, ràng buộc toàn vẹn, các hàm repository.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { migrate } = require("../src/db/migrate");
const { migrateAndSeed } = require("../server");
const { pool, dbToday, addDays } = require("./helpers/testServer");
const waitlistRepository = require("../src/repositories/waitlistRepository");
const offerRepository = require("../src/repositories/offerRepository");
const notificationRepository = require("../src/repositories/notificationRepository");

let today;

async function withClient(fn) {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

async function insertEntry(client, overrides = {}) {
  return waitlistRepository.create(client, {
    patientId: 1,
    doctorId: 1,
    dateFrom: today,
    dateTo: addDays(today, 7),
    type: null,
    currentAppointmentId: null,
    createdBy: 1,
    ...overrides,
  });
}

test.before(async () => {
  await migrateAndSeed({ reset: true });
  today = await dbToday();
});

test.beforeEach(async () => {
  await migrateAndSeed({ reset: true });
});

test.after(async () => {
  await pool.end();
});

test("T01: migration is idempotent and creates the 3 waitlist tables", async () => {
  await migrate();
  await migrate();
  const { rows } = await pool.query(
    `select table_name from information_schema.tables
     where table_schema = 'public'
       and table_name in ('waitlist_entries', 'slot_offers', 'notifications')
     order by table_name`,
  );
  assert.deepEqual(rows.map((r) => r.table_name), ["notifications", "slot_offers", "waitlist_entries"]);
});

test("T01: seed reset (truncate cascade) also clears waitlist tables", async () => {
  await withClient((client) => insertEntry(client));
  await migrateAndSeed({ reset: true });
  const { rows } = await pool.query("select count(*)::int as count from waitlist_entries");
  assert.equal(rows[0].count, 0);
});

test("T01: date_to before date_from is rejected by the database", async () => {
  await assert.rejects(
    withClient((client) => insertEntry(client, { dateFrom: addDays(today, 5), dateTo: today })),
    (error) => error.code === "23514",
  );
});

test("T01/A1: DB allows non-overlapping open entries per (patient, doctor) and rejects overlapping ones", async () => {
  await withClient(async (client) => {
    await insertEntry(client, { dateFrom: today, dateTo: addDays(today, 6) });
    // Không còn unique index theo bác sĩ: khoảng ngày rời nhau phải lưu được.
    await insertEntry(client, { dateFrom: addDays(today, 7), dateTo: addDays(today, 13) });
    // Khoảng giao nhau (chạm biên ngày thứ 13) bị exclusion constraint chặn.
    await assert.rejects(
      insertEntry(client, { dateFrom: addDays(today, 13), dateTo: addDays(today, 15) }),
      (error) => error.code === "23P01",
    );
    // Bác sĩ khác hoặc mục đã đóng thì không bị chặn.
    await insertEntry(client, { doctorId: 2 });
  });
  const { rows } = await pool.query(
    "select count(*)::int as count from pg_indexes where indexname = 'one_open_entry_per_patient_doctor'",
  );
  assert.equal(rows[0].count, 0);
});

test("T02/A1: findOpenOverlapping detects overlapping open ranges only", async () => {
  await withClient(async (client) => {
    const e = await insertEntry(client, { dateFrom: addDays(today, 2), dateTo: addDays(today, 5) });
    const find = (from, to, doctorId = 1) =>
      waitlistRepository.findOpenOverlapping(client, {
        patientId: 1, doctorId, dateFrom: addDays(today, from), dateTo: addDays(today, to),
      });

    assert.ok(await find(2, 5), "trùng y hệt");
    assert.ok(await find(0, 2), "chạm biên trái (cùng 1 ngày) vẫn là giao nhau");
    assert.ok(await find(5, 9), "chạm biên phải");
    assert.ok(await find(3, 4), "nằm bên trong");
    assert.equal(await find(0, 1), null, "rời bên trái");
    assert.equal(await find(6, 9), null, "rời bên phải");
    assert.equal(await find(2, 5, 2), null, "bác sĩ khác");

    await waitlistRepository.close(client, e.id, "removed");
    assert.equal(await find(2, 5), null, "mục đã đóng không tính");
  });
});

test("T02: waitlistRepository counts open entries and returns camelCase detail", async () => {
  await withClient(async (client) => {
    const a = await insertEntry(client, { type: "online" });
    const b = await insertEntry(client, { doctorId: 2 });
    await insertEntry(client, { patientId: 2, doctorId: 1, createdBy: 3 });
    await waitlistRepository.close(client, b.id, "removed");

    assert.equal(await waitlistRepository.countOpenByPatient(client, 1), 1);

    const detail = await waitlistRepository.findDetailedById(a.id);
    assert.equal(detail.patientId, 1);
    assert.equal(detail.doctorId, 1);
    assert.equal(detail.status, "waiting");
    assert.equal(detail.type, "online");
    assert.equal(detail.dateFrom, today);
    assert.ok(detail.doctorName && detail.specialization && detail.createdAt);
    assert.equal(detail.closedAt, null);

    const mine = await waitlistRepository.listByPatient(1);
    assert.deepEqual(mine.map((e) => e.patientId), [1, 1]);
  });
});

test("T02: offerRepository enforces one open offer per slot and per patient", async () => {
  await withClient(async (client) => {
    const e1 = await insertEntry(client);
    const e2 = await insertEntry(client, { patientId: 2, createdBy: 3 });

    const first = await offerRepository.createOpen(client, { entryId: e1.id, slotId: 1, patientId: 1, ttlMinutes: 30 });
    assert.ok(first, "offer đầu tiên được tạo");

    const sameSlot = await offerRepository.createOpen(client, { entryId: e2.id, slotId: 1, patientId: 2, ttlMinutes: 30 });
    assert.equal(sameSlot, null, "slot đã có offer mở → không tạo, không ném lỗi");

    const samePatient = await offerRepository.createOpen(client, { entryId: e1.id, slotId: 3, patientId: 1, ttlMinutes: 30 });
    assert.equal(samePatient, null, "bệnh nhân đã có offer mở → không tạo");

    const open = await offerRepository.findOpenByEntryForUpdate(client, e1.id);
    assert.equal(open.id, first.id);

    await offerRepository.resolve(client, first.id, { status: "declined", resolvedBy: 1 });
    assert.equal(await offerRepository.findOpenByEntryForUpdate(client, e1.id), null);
    const next = await offerRepository.createOpen(client, { entryId: e2.id, slotId: 1, patientId: 2, ttlMinutes: 30 });
    assert.ok(next, "sau khi offer cũ kết thúc, slot được đề xuất tiếp");

    const detail = await offerRepository.findDetailedById(next.id);
    assert.equal(detail.status, "offered");
    assert.equal(detail.slotId, 1);
    assert.ok(new Date(detail.expiresAt) > new Date(), "expiresAt nằm trong tương lai");
    assert.equal((await offerRepository.listByPatient(1))[0].status, "declined");
  });
});

test("T02: notificationRepository creates, lists unread and marks read only for the owner", async () => {
  const created = await withClient((client) =>
    notificationRepository.create(client, { userId: 1, kind: "offer_created", message: "Có khung giờ phù hợp" }),
  );
  assert.equal((await notificationRepository.listByUser(1, { unreadOnly: true })).length, 1);

  assert.equal(await notificationRepository.markRead(created.id, 3), null, "người khác không đánh dấu được");
  assert.ok(await notificationRepository.markRead(created.id, 1));
  assert.equal((await notificationRepository.listByUser(1, { unreadOnly: true })).length, 0);
  const all = await notificationRepository.listByUser(1);
  assert.equal(all.length, 1);
  assert.ok(all[0].readAt);
});
