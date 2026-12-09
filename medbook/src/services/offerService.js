// Ghép slot ↔ người chờ và vòng đời offer (T04, T06, T07 — US-03, US-04, US-06).
// Thứ tự khóa (D3): appointment → slot (id tăng dần) → offer → mục chờ.
const { getClient } = require("../db/pool");
const offerRepository = require("../repositories/offerRepository");
const waitlistRepository = require("../repositories/waitlistRepository");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const notificationRepository = require("../repositories/notificationRepository");
const matchingRepository = require("../repositories/matchingRepository");
const config = require("../config/waitlist");
const { toInt } = require("../utils/validate");
const { httpError } = require("../errors");

const MESSAGES = {
  notFound: "Không tìm thấy đề xuất",
  forbidden: "Không đủ quyền",
  expired: "Đề xuất đã hết hạn",
  unavailable: "Khung giờ không còn khả dụng",
  resolved: "Đề xuất đã được xử lý",
  overlap: "Trùng giờ với lịch khác của bạn",
  held: "Khung giờ đang được giữ cho bệnh nhân trong danh sách chờ",
};

async function inTransaction(work) {
  const client = await getClient();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function openOffer(client, { entryId, slotId, patientId, slotStartsAt }) {
  const offer = await offerRepository.createOpen(client, {
    entryId,
    slotId,
    patientId,
    ttlMinutes: config.offerTtlMinutes(),
    slotStartsAt,
  });
  if (!offer) return null;
  await waitlistRepository.setStatus(client, entryId, "offered");
  await notificationRepository.createForPatient(client, {
    patientId,
    kind: "offer_created",
    message: `Có khung giờ phù hợp: ${await matchingRepository.describeSlot(client, slotId)}. Vui lòng phản hồi trước khi đề xuất hết hạn.`,
    offerId: offer.id,
  });
  return offer;
}

/**
 * SlotAvailable: tạo tối đa MỘT offer cho slot, trong transaction của người gọi.
 * notifyStaffIfEmpty: AC-06.3 — báo nhân viên khi slot vừa giải phóng mà không có người nhận.
 */
async function matchSlot(client, slotId, { notifyStaffIfEmpty = false } = {}) {
  if (!config.isEnabled()) return null;
  const slot = await slotRepository.findForUpdate(client, slotId);
  if (!slot || slot.status !== "available") return null;

  const candidates = await matchingRepository.findCandidates(client, {
    slotId,
    timezone: config.hospitalTimezone(),
    leadMinutes: config.offerMinLeadMinutes(),
  });
  for (const candidate of candidates) {
    if (candidate.overlaps) {
      // AC-06.2: bỏ qua người bị trùng giờ và ghi lại.
      console.info(`[waitlist] slot ${slotId}: bỏ qua mục chờ ${candidate.entry_id} do trùng giờ (BR-02)`);
      continue;
    }
    const offer = await openOffer(client, {
      entryId: candidate.entry_id,
      slotId,
      patientId: candidate.patient_id,
      slotStartsAt: candidate.slot_starts_at,
    });
    if (offer) return offer;
  }

  if (notifyStaffIfEmpty) {
    await notificationRepository.createForStaff(client, {
      kind: "slot_unclaimed",
      message: `Khung giờ ${await matchingRepository.describeSlot(client, slotId)} chưa có người chờ phù hợp.`,
    });
  }
  return null;
}

/** EntryCreated (AC-01.7): đề xuất ngay slot sớm nhất phù hợp cho một mục chờ mới. */
async function matchEntry(client, entryId) {
  if (!config.isEnabled()) return null;
  const slots = await matchingRepository.findSlotsForEntry(client, {
    entryId,
    timezone: config.hospitalTimezone(),
    leadMinutes: config.offerMinLeadMinutes(),
  });
  for (const slot of slots) {
    const offer = await openOffer(client, {
      entryId,
      slotId: slot.slot_id,
      patientId: slot.patient_id,
      slotStartsAt: slot.slot_starts_at,
    });
    if (offer) return offer;
  }
  return null;
}

// Offer quá hạn: ghi nhận lần bỏ lỡ, gỡ mục chờ nếu quá ngưỡng (Q6), chuyển người kế tiếp.
async function expireLocked(client, offer, entry) {
  await offerRepository.resolve(client, offer.id, { status: "expired", reason: "Quá hạn phản hồi" });
  const missCount = entry.miss_count + 1;
  const removed = missCount >= config.maxMisses();
  if (entry.status === "offered") {
    await waitlistRepository.setStatus(client, entry.id, "waiting", { missCount });
    if (removed) await waitlistRepository.close(client, entry.id, "removed");
  }
  await notificationRepository.createForPatient(client, {
    patientId: offer.patient_id,
    kind: "offer_expired",
    message: removed
      ? `Đề xuất đã hết hạn. Bạn đã bỏ lỡ ${missCount} lần liên tiếp nên được gỡ khỏi danh sách chờ.`
      : "Đề xuất khung giờ đã hết hạn. Bạn vẫn ở trong danh sách chờ.",
    offerId: offer.id,
  });
  await matchSlot(client, offer.slot_id, { notifyStaffIfEmpty: true });
}

/** Slot bị chặn khi đang có offer mở (AC-06.12). Gọi khi đã khóa slot. */
async function withdrawForBlockedSlot(client, slotId, staffUserId) {
  const offer = await offerRepository.findOpenBySlotForUpdate(client, slotId);
  if (!offer) return;
  await offerRepository.resolve(client, offer.id, {
    status: "unavailable",
    resolvedBy: staffUserId,
    reason: "Nhân viên chặn khung giờ",
  });
  await waitlistRepository.setStatus(client, offer.entry_id, "waiting");
  await notificationRepository.createForPatient(client, {
    patientId: offer.patient_id,
    kind: "offer_unavailable",
    message: "Khung giờ được đề xuất không còn khả dụng. Bạn vẫn ở trong danh sách chờ.",
    offerId: offer.id,
  });
}

async function findOwnedOffer(offerId, user) {
  const id = toInt(offerId);
  const offer = id ? await offerRepository.findById(id) : null;
  if (!offer) throw httpError(404, MESSAGES.notFound);
  if (offer.patient_id !== user.patientId) throw httpError(403, MESSAGES.forbidden);
  return offer;
}

function assertStillOpen(offer) {
  if (offer.status === "offered") return;
  if (offer.status === "expired") throw httpError(409, MESSAGES.expired);
  if (offer.status === "unavailable") throw httpError(409, MESSAGES.unavailable);
  throw httpError(409, MESSAGES.resolved);
}

/** AC-03.x. Trả về lịch hẹn mới. */
async function accept({ offerId, user }) {
  const found = await findOwnedOffer(offerId, user);
  const entryRow = await waitlistRepository.findDetailedById(found.entry_id);

  const outcome = await inTransaction(async (client) => {
    let oldAppointment = null;
    if (entryRow.currentAppointmentId) {
      oldAppointment = await appointmentRepository.findForUpdate(client, entryRow.currentAppointmentId);
    }
    const slotIds = [found.slot_id, oldAppointment?.slot_id].filter(Boolean).sort((a, b) => a - b);
    const slots = new Map();
    for (const slotId of slotIds) {
      slots.set(slotId, await slotRepository.findForUpdate(client, slotId));
    }
    const offer = await offerRepository.findForUpdate(client, found.id);
    assertStillOpen(offer);
    const entry = await waitlistRepository.findFullForUpdate(client, offer.entry_id);

    // Hai nhánh dưới đây cần COMMIT trạng thái mới rồi mới trả 409.
    if (offer.expired) {
      await expireLocked(client, offer, entry);
      return { error: MESSAGES.expired };
    }
    const slot = slots.get(offer.slot_id);
    const taken = await appointmentRepository.countActiveBySlotTx(client, offer.slot_id);
    if (slot.status !== "available" || taken > 0) {
      await offerRepository.resolve(client, offer.id, { status: "unavailable", reason: "Slot không còn trống" });
      await waitlistRepository.setStatus(client, entry.id, "waiting");
      return { error: MESSAGES.unavailable };
    }

    // Lịch cũ chỉ bị hủy khi còn hoạt động, đúng chủ và mục chờ vẫn liên kết với nó.
    const replaces = oldAppointment
      && oldAppointment.patient_id === user.patientId
      && oldAppointment.status !== "cancelled"
      && entry.current_appointment_id === entryRow.currentAppointmentId;

    const overlaps = await appointmentRepository.hasOverlap(client, {
      patientId: user.patientId,
      slotId: offer.slot_id,
      excludeAppointmentId: replaces ? oldAppointment.id : null,
    });
    if (overlaps) throw httpError(409, MESSAGES.overlap);

    await slotRepository.updateStatus(client, offer.slot_id, "booked");
    const appointment = await appointmentRepository.create(client, {
      patientId: user.patientId,
      slotId: offer.slot_id,
      type: entry.type || "in_person",
    });
    if (replaces) {
      await appointmentRepository.updateStatus(client, oldAppointment.id, "cancelled");
      await slotRepository.updateStatus(client, oldAppointment.slot_id, "available");
    }
    await offerRepository.resolve(client, offer.id, {
      status: "accepted",
      resolvedBy: user.id,
      appointmentId: appointment.id,
    });
    await waitlistRepository.close(client, entry.id, "fulfilled");

    const label = await matchingRepository.describeSlot(client, offer.slot_id);
    await notificationRepository.createForPatient(client, {
      patientId: user.patientId,
      kind: "offer_accepted",
      message: `Đã đặt lịch ${label}${replaces ? " và hủy lịch cũ" : ""}. Lịch đang chờ nhân viên xác nhận.`,
      offerId: offer.id,
    });
    await notificationRepository.createForStaff(client, {
      kind: "offer_accepted",
      message: `${user.name} đã nhận khung giờ ${label}. Vui lòng xác nhận lịch.`,
    });
    if (replaces) {
      await matchSlot(client, oldAppointment.slot_id, { notifyStaffIfEmpty: true });
    }
    return { appointmentId: appointment.id };
  });

  if (outcome.error) throw httpError(409, outcome.error);
  return appointmentRepository.findDetailedById(outcome.appointmentId);
}

/** US-04. Bệnh nhân từ chối: giữ vị trí trong hàng (Q6). */
async function decline({ offerId, user }) {
  const found = await findOwnedOffer(offerId, user);
  const outcome = await inTransaction(async (client) => {
    await slotRepository.findForUpdate(client, found.slot_id);
    const offer = await offerRepository.findForUpdate(client, found.id);
    assertStillOpen(offer);
    const entry = await waitlistRepository.findFullForUpdate(client, offer.entry_id);
    if (offer.expired) {
      await expireLocked(client, offer, entry);
      return { error: MESSAGES.expired };
    }
    await offerRepository.resolve(client, offer.id, { status: "declined", resolvedBy: user.id });
    await waitlistRepository.setStatus(client, entry.id, "waiting", { missCount: 0 });
    await matchSlot(client, offer.slot_id, { notifyStaffIfEmpty: true });
    return {};
  });
  if (outcome.error) throw httpError(409, outcome.error);
  return offerRepository.findDetailedById(found.id);
}

/** Một offer quá hạn, mỗi offer một transaction. Trả về true nếu đã chuyển 'expired'. */
async function expire(offerId, slotId) {
  return inTransaction(async (client) => {
    await slotRepository.findForUpdate(client, slotId);
    const offer = await offerRepository.findForUpdate(client, offerId);
    if (!offer || offer.status !== "offered" || !offer.expired) return false;
    const entry = await waitlistRepository.findFullForUpdate(client, offer.entry_id);
    await expireLocked(client, offer, entry);
    return true;
  });
}

async function listMyOffers(patientId) {
  return offerRepository.listByPatient(patientId);
}

module.exports = {
  MESSAGES,
  matchSlot,
  matchEntry,
  accept,
  decline,
  expire,
  withdrawForBlockedSlot,
  listMyOffers,
};
