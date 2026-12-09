const notificationRepository = require("../repositories/notificationRepository");
const { toInt } = require("../utils/validate");
const { httpError } = require("../errors");

async function list(userId, { unread } = {}) {
  return notificationRepository.listByUser(userId, { unreadOnly: unread === "true" });
}

async function markRead(notificationId, user) {
  const id = toInt(notificationId);
  const owner = id ? await notificationRepository.findOwner(id) : null;
  if (!owner) throw httpError(404, "Không tìm thấy thông báo");
  if (owner !== user.id) throw httpError(403, "Không đủ quyền");
  await notificationRepository.markRead(id, user.id);
  return notificationRepository.findDetailedById(id);
}

module.exports = { list, markRead };
