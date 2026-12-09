const { getClient } = require("../db/pool");
const slotRepository = require("../repositories/slotRepository");
const offerRepository = require("../repositories/offerRepository");
const offerService = require("./offerService");
const waitlistConfig = require("../config/waitlist");
const appointmentRepository = require("../repositories/appointmentRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

function normalizeStatus(status) {
  if (!status) return undefined;
  if (!["available", "booked"].includes(status)) {
    throw httpError(400, "Trạng thái slot không hợp lệ");
  }
  return status;
}

async function listManageableSlots({ date }) {
  return slotRepository.listAllUpcoming({ date });
}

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

async function createSlot({ doctorId, date, startTime, endTime }) {
  const normalizedDoctorId = toInt(required(doctorId, "doctorId"));
  if (!normalizedDoctorId) throw httpError(400, "doctorId không hợp lệ");
  const slot = {
    doctorId: normalizedDoctorId,
    date: required(date, "date"),
    startTime: required(startTime, "startTime"),
    endTime: required(endTime, "endTime"),
    status: "available",
  };
  const id = await inTransaction(async (client) => {
    const slotId = await slotRepository.insert(client, slot);
    await offerService.matchSlot(client, slotId);
    return slotId;
  });
  return slotRepository.findDetailedById(id);
}

async function updateSlot({ id, startTime, endTime, status, userId }) {
  const slotId = toInt(id);
  const normalizedStatus = normalizeStatus(status);

  await inTransaction(async (client) => {
    const slot = slotId ? await slotRepository.findForUpdate(client, slotId) : null;
    if (!slot) throw httpError(404, "Không tìm thấy khung giờ");

    // Mở lại slot đang có lịch hẹn sẽ khiến slots.status lệch với appointments,
    // và người đặt tiếp theo va vào unique index rồi nhận lỗi khó hiểu.
    if (normalizedStatus === "available"
      && (await appointmentRepository.countActiveBySlotTx(client, slotId)) > 0) {
      throw httpError(409, "Không thể mở lại khung giờ đang có lịch hẹn");
    }

    if (waitlistConfig.isEnabled()) {
      if (normalizedStatus === "booked") {
        await offerService.withdrawForBlockedSlot(client, slotId, userId);
      } else if (
        (startTime && String(startTime).slice(0, 5) !== slot.start_time)
        || (endTime && String(endTime).slice(0, 5) !== slot.end_time)
      ) {
        // AC-06.13: không đổi giờ khi đang có offer mở.
        if (await offerRepository.findOpenBySlotForUpdate(client, slotId)) {
          throw httpError(409, "Không thể đổi giờ khung giờ đang được đề xuất cho người chờ");
        }
      }
    }

    await slotRepository.update(client, {
      id: slotId,
      startTime,
      endTime,
      status: normalizedStatus,
    });
    if (normalizedStatus === "available") {
      await offerService.matchSlot(client, slotId);
    }
  });
  return slotRepository.findDetailedById(slotId);
}

module.exports = { listManageableSlots, createSlot, updateSlot };
