// Tiện ích dùng chung cho các file test của tính năng waitlist.
// Không đặt tên *.test.js để `npm test` (tests/*.test.js) không chạy file này như một bộ test.
const { app, migrateAndSeed, pool } = require("../../server");

function createTestServer() {
  const state = { server: null, baseUrl: null };

  async function start() {
    await migrateAndSeed({ reset: true });
    state.server = app.listen(0);
    await new Promise((resolve) => state.server.once("listening", resolve));
    state.baseUrl = `http://127.0.0.1:${state.server.address().port}`;
  }

  async function stop() {
    if (state.server) {
      await new Promise((resolve, reject) => {
        state.server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await pool.end();
  }

  async function request(path, { method = "GET", userId, body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (userId !== undefined) headers["X-Demo-User-Id"] = String(userId);
    const response = await fetch(`${state.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  return { start, stop, request, reset: () => migrateAndSeed({ reset: true }) };
}

async function dbToday() {
  const result = await pool.query("select to_char(current_date, 'YYYY-MM-DD') as today");
  return result.rows[0].today;
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = { createTestServer, dbToday, addDays, pool };
