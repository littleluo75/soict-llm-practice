// Cấu hình tính năng danh sách chờ. Đọc process.env ở mỗi lần gọi để test và vận hành đổi được.
const { toInt } = require("../utils/validate");

function envInt(name, fallback, min = 1) {
  const value = toInt(process.env[name]);
  return value !== null && value >= min ? value : fallback;
}

module.exports = {
  isEnabled: () => process.env.WAITLIST_ENABLED === "true",
  offerTtlMinutes: () => envInt("OFFER_TTL_MINUTES", 15),
  offerMinLeadMinutes: () => envInt("OFFER_MIN_LEAD_MINUTES", 120, 0),
  sweepIntervalSeconds: () => envInt("OFFER_SWEEP_INTERVAL_SECONDS", 30),
  maxMisses: () => envInt("WAITLIST_MAX_MISSES", 2),
  // Slot lưu date + time không múi giờ; mọi so sánh với now() dùng giờ bệnh viện (SR-14).
  hospitalTimezone: () => process.env.HOSPITAL_TZ || "Asia/Ho_Chi_Minh",
};
