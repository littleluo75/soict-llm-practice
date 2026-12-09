// Cờ tính năng WAITLIST_ENABLED (mặc định tắt). Khi tắt, API waitlist trả 404 như route không tồn tại,
// để có thể rollback tính năng mà không phải gỡ code (ApiEventCatalogue §4).
// Đọc biến môi trường ở mỗi request để bật/tắt được mà không cần nạp lại module.
const { isEnabled: isWaitlistEnabled } = require("../config/waitlist");

function requireWaitlistEnabled(req, res, next) {
  if (!isWaitlistEnabled()) {
    return res.status(404).json({ error: "Không tìm thấy API" });
  }
  next();
}

module.exports = { requireWaitlistEnabled, isWaitlistEnabled };
