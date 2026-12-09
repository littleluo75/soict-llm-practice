const express = require("express");
const path = require("path");
const { pool, waitForDatabase } = require("./src/db/pool");
const { migrate } = require("./src/db/migrate");
const { seed } = require("./src/db/seed");
const authRoutes = require("./src/routes/auth.routes");
const doctorRoutes = require("./src/routes/doctors.routes");
const appointmentRoutes = require("./src/routes/appointments.routes");
const waitlistRoutes = require("./src/routes/waitlist.routes");
const offerRoutes = require("./src/routes/offers.routes");
const notificationRoutes = require("./src/routes/notifications.routes");
const { startSweeper } = require("./src/services/offerSweeper");
const waitlistConfig = require("./src/config/waitlist");

const PORT = Number(process.env.PORT || 4300);

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", async (req, res, next) => {
  try {
    await pool.query("select 1");
    res.json({ ok: true, service: "medbook" });
  } catch (error) {
    next(error);
  }
});

app.use("/api", authRoutes);
app.use("/api", doctorRoutes);
app.use("/api", appointmentRoutes);
app.use("/api", waitlistRoutes);
app.use("/api", offerRoutes);
app.use("/api", notificationRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Không tìm thấy API" });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, req, res, _next) => {
  // Vi phạm unique index (PostgreSQL 23505) do ghi đồng thời: trả 409 thay vì 500 (D5).
  if (!error.statusCode && error.code === "23505") {
    return res.status(409).json({ error: "Dữ liệu bị trùng, vui lòng thử lại" });
  }
  // Deadlock hiếm gặp giữa các luồng cùng khóa (SR-05): cho người dùng thử lại.
  if (!error.statusCode && error.code === "40P01") {
    return res.status(409).json({ error: "Hệ thống đang bận, vui lòng thử lại" });
  }
  const status = error.statusCode || error.status || 500;
  if (status >= 500) console.error(error);
  // DEF-03: lỗi 500 không trả thông điệp nội bộ (PostgreSQL, stack) ra ngoài.
  res.status(status).json({ error: status >= 500 ? "Lỗi máy chủ" : error.message });
});

async function migrateAndSeed(options = {}) {
  await migrate();
  await seed(options);
}

async function start() {
  await waitForDatabase();
  await migrateAndSeed();
  if (waitlistConfig.isEnabled()) startSweeper();
  app.listen(PORT, () => {
    console.log(`MedBook đang chạy tại http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { app, pool, migrateAndSeed, waitForDatabase };
