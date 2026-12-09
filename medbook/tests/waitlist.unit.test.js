/**
 * Unit test thuần (không cần database) cho phần kiểm tra đầu vào của US-01
 * và cờ tính năng WAITLIST_ENABLED. Test theo hành vi: đầu vào → kết quả / mã lỗi.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRegistrationInput, maxOpenEntries, maxRangeDays, MESSAGES } = require("../src/services/waitlistService");
const { requireWaitlistEnabled } = require("../src/middleware/requireWaitlistEnabled");

function expectHttpError(fn, statusCode, message) {
  assert.throws(fn, (error) => {
    assert.equal(error.statusCode, statusCode);
    if (message) assert.equal(error.message, message);
    return true;
  });
}

const valid = { doctorId: 1, dateFrom: "2030-01-10", dateTo: "2030-01-16" };

test("AC-01.1: valid input is normalized; optional fields default to null", () => {
  assert.deepEqual(parseRegistrationInput(valid), {
    doctorId: 1,
    dateFrom: "2030-01-10",
    dateTo: "2030-01-16",
    type: null,
    currentAppointmentId: null,
  });
});

test("AC-01.1: numeric strings and type/currentAppointmentId are accepted", () => {
  const parsed = parseRegistrationInput({
    ...valid,
    doctorId: "2",
    type: "online",
    currentAppointmentId: "7",
  });
  assert.equal(parsed.doctorId, 2);
  assert.equal(parsed.type, "online");
  assert.equal(parsed.currentAppointmentId, 7);
});

test("AC-01.1: a single-day range (dateFrom = dateTo) is valid", () => {
  const parsed = parseRegistrationInput({ ...valid, dateTo: valid.dateFrom });
  assert.equal(parsed.dateTo, valid.dateFrom);
});

test("AC-01.4: missing doctorId / dateFrom / dateTo → 400", () => {
  expectHttpError(() => parseRegistrationInput({ ...valid, doctorId: undefined }), 400, "Thiếu doctorId");
  expectHttpError(() => parseRegistrationInput({ ...valid, dateFrom: "" }), 400, "Thiếu dateFrom");
  expectHttpError(() => parseRegistrationInput({ ...valid, dateTo: null }), 400, "Thiếu dateTo");
  expectHttpError(() => parseRegistrationInput(), 400, "Thiếu doctorId");
});

test("AC-01.4: non-numeric or non-positive doctorId → 400", () => {
  expectHttpError(() => parseRegistrationInput({ ...valid, doctorId: "abc" }), 400);
  expectHttpError(() => parseRegistrationInput({ ...valid, doctorId: 0 }), 400);
  expectHttpError(() => parseRegistrationInput({ ...valid, doctorId: -3 }), 400);
});

test("AC-01.4: dateTo before dateFrom → 400 Khoảng ngày không hợp lệ", () => {
  expectHttpError(
    () => parseRegistrationInput({ ...valid, dateFrom: "2030-01-16", dateTo: "2030-01-10" }),
    400,
    MESSAGES.invalidRange,
  );
});

test("AC-01.4: malformed or impossible dates → 400", () => {
  for (const bad of ["2030/01/10", "10-01-2030", "2030-1-5", "2030-02-30", "2030-13-01", "hôm nay", 20300110]) {
    expectHttpError(() => parseRegistrationInput({ ...valid, dateFrom: bad }), 400, MESSAGES.invalidDate);
  }
});

test("A4: a range of exactly 7 days (inclusive) is accepted", () => {
  const parsed = parseRegistrationInput({ ...valid, dateFrom: "2030-01-28", dateTo: "2030-02-03" });
  assert.equal(parsed.dateTo, "2030-02-03");
});

test("A4: a range longer than 7 days → 400 Khoảng ngày chờ tối đa 7 ngày", () => {
  expectHttpError(
    () => parseRegistrationInput({ ...valid, dateFrom: "2030-01-10", dateTo: "2030-01-17" }),
    400,
    "Khoảng ngày chờ tối đa 7 ngày",
  );
});

test("A4: maximum range is configurable via WAITLIST_MAX_RANGE_DAYS", (t) => {
  const original = process.env.WAITLIST_MAX_RANGE_DAYS;
  t.after(() => {
    if (original === undefined) delete process.env.WAITLIST_MAX_RANGE_DAYS;
    else process.env.WAITLIST_MAX_RANGE_DAYS = original;
  });
  delete process.env.WAITLIST_MAX_RANGE_DAYS;
  assert.equal(maxRangeDays(), 7);
  process.env.WAITLIST_MAX_RANGE_DAYS = "3";
  expectHttpError(() => parseRegistrationInput(valid), 400, "Khoảng ngày chờ tối đa 3 ngày");
});

test("AC-01.4: unknown appointment type → 400", () => {
  expectHttpError(() => parseRegistrationInput({ ...valid, type: "home_visit" }), 400, MESSAGES.invalidType);
});

test("AC-01.4: invalid currentAppointmentId → 400", () => {
  expectHttpError(() => parseRegistrationInput({ ...valid, currentAppointmentId: "x" }), 400);
  expectHttpError(() => parseRegistrationInput({ ...valid, currentAppointmentId: 0 }), 400);
});

test("AC-01.5: open-entry limit defaults to 3 and is configurable", (t) => {
  const original = process.env.WAITLIST_MAX_OPEN_ENTRIES;
  t.after(() => {
    if (original === undefined) delete process.env.WAITLIST_MAX_OPEN_ENTRIES;
    else process.env.WAITLIST_MAX_OPEN_ENTRIES = original;
  });
  delete process.env.WAITLIST_MAX_OPEN_ENTRIES;
  assert.equal(maxOpenEntries(), 3);
  process.env.WAITLIST_MAX_OPEN_ENTRIES = "5";
  assert.equal(maxOpenEntries(), 5);
  process.env.WAITLIST_MAX_OPEN_ENTRIES = "0";
  assert.equal(maxOpenEntries(), 3, "giá trị không hợp lệ quay về mặc định");
});

test("feature flag: WAITLIST_ENABLED off → 404, on → next()", (t) => {
  const original = process.env.WAITLIST_ENABLED;
  t.after(() => {
    if (original === undefined) delete process.env.WAITLIST_ENABLED;
    else process.env.WAITLIST_ENABLED = original;
  });

  function run() {
    const res = {
      statusCode: null,
      payload: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.payload = payload; return this; },
    };
    let nextCalled = false;
    requireWaitlistEnabled({}, res, () => { nextCalled = true; });
    return { res, nextCalled };
  }

  delete process.env.WAITLIST_ENABLED;
  let result = run();
  assert.equal(result.res.statusCode, 404);
  assert.equal(result.nextCalled, false);

  process.env.WAITLIST_ENABLED = "true";
  result = run();
  assert.equal(result.nextCalled, true);
  assert.equal(result.res.statusCode, null);
});
