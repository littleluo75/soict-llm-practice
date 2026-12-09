const { getClient } = require("../db/pool");
const waitlistRepository = require("../repositories/waitlistRepository");
const offerRepository = require("../repositories/offerRepository");
const doctorRepository = require("../repositories/doctorRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const slotRepository = require("../repositories/slotRepository");
const offerService = require("./offerService");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

const ENTRY_TYPES = ["in_person", "online"];
const ACTIVE_APPOINTMENT_STATUSES = ["booked", "confirmed"];
const DEFAULT_MAX_OPEN_ENTRIES = 3; // A5 (Q15) — đã chốt: giữ 3
const DEFAULT_MAX_RANGE_DAYS = 7; // A4 — đã chốt: khoảng chờ tối đa 1 tuần (tính cả 2 đầu)

// Thông điệp lỗi của API waitlist (A3 — bổ sung vào API catalogue, xem doc/waitlist-api.md).
const MESSAGES = {
  invalidRange: "Khoảng ngày không hợp lệ",
  invalidDate: "Ngày phải có dạng YYYY-MM-DD và là ngày có thật",
  rangeEndsInPast: "Ngày kết thúc đã qua",
  invalidDoctorId: "doctorId không hợp lệ",
  invalidType: "Loại khám không hợp lệ (in_person hoặc online)",
  invalidAppointmentId: "currentAppointmentId không hợp lệ",
  doctorNotFound: "Không tìm thấy bác sĩ",
  appointmentNotFound: "Không tìm thấy lịch hẹn hiện tại",
  appointmentNotOwned: "Lịch hẹn hiện tại không thuộc về bạn",
  appointmentInactive: "Lịch hẹn hiện tại đã bị hủy, không thể dùng để đổi lịch",
  appointmentOtherDoctor: "Lịch hẹn hiện tại không thuộc bác sĩ đã chọn",
  duplicate: "Bạn đã có mục chờ với bác sĩ này trùng khoảng ngày đã chọn",
};

function rangeTooLongMessage(maxDays) {
  return `Khoảng ngày chờ tối đa ${maxDays} ngày`;
}

function limitReachedMessage(limit) {
  return `Đã đạt số mục chờ tối đa (${limit})`;
}

function positiveEnvInt(name, fallback) {
  const value = toInt(process.env[name]);
  return value && value > 0 ? value : fallback;
}

function maxOpenEntries() {
  return positiveEnvInt("WAITLIST_MAX_OPEN_ENTRIES", DEFAULT_MAX_OPEN_ENTRIES);
}

function maxRangeDays() {
  return positiveEnvInt("WAITLIST_MAX_RANGE_DAYS", DEFAULT_MAX_RANGE_DAYS);
}

function parseIsoDate(value, name) {
  required(value, name);
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw httpError(400, MESSAGES.invalidDate);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  // Loại ngày không có thật như 2026-02-30 (Date sẽ tự "trôi" sang tháng sau).
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw httpError(400, MESSAGES.invalidDate);
  }
  return value;
}

// Số ngày của khoảng [dateFrom, dateTo], tính cả hai đầu.
function inclusiveDays(dateFrom, dateTo) {
  const ms = Date.parse(`${dateTo}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`);
  return Math.round(ms / 86400000) + 1;
}

function parseOptionalPositiveInt(value, message) {
  if (value === undefined || value === null || value === "") return null;
  const number = toInt(value);
  if (!number || number <= 0) throw httpError(400, message);
  return number;
}

/**
 * Chuẩn hóa và kiểm tra body của POST /api/waitlist — không cần database.
 * Kiểm tra phụ thuộc dữ liệu (ngày đã qua, bác sĩ tồn tại, lịch hiện có) nằm ở registerToWaitlist.
 */
function parseRegistrationInput(body = {}) {
  const doctorId = toInt(required(body.doctorId, "doctorId"));
  if (!doctorId || doctorId <= 0) throw httpError(400, MESSAGES.invalidDoctorId);

  const dateFrom = parseIsoDate(body.dateFrom, "dateFrom");
  const dateTo = parseIsoDate(body.dateTo, "dateTo");
  // Chuỗi YYYY-MM-DD so sánh theo thứ tự từ điển trùng với thứ tự thời gian.
  if (dateTo < dateFrom) throw httpError(400, MESSAGES.invalidRange);
  const maxDays = maxRangeDays();
  if (inclusiveDays(dateFrom, dateTo) > maxDays) {
    throw httpError(400, rangeTooLongMessage(maxDays));
  }

  let type = null;
  if (body.type !== undefined && body.type !== null && body.type !== "") {
    if (!ENTRY_TYPES.includes(body.type)) throw httpError(400, MESSAGES.invalidType);
    type = body.type;
  }

  const currentAppointmentId = parseOptionalPositiveInt(
    body.currentAppointmentId,
    MESSAGES.invalidAppointmentId,
  );

  return { doctorId, dateFrom, dateTo, type, currentAppointmentId };
}

// AC-01.2: lịch muốn đổi phải là lịch đang hoạt động của chính bệnh nhân, với cùng bác sĩ.
async function assertLinkableAppointment(appointmentId, { patientId, doctorId }) {
  const appointment = await appointmentRepository.findDetailedById(appointmentId);
  if (!appointment) throw httpError(404, MESSAGES.appointmentNotFound);
  if (appointment.patientId !== patientId) throw httpError(403, MESSAGES.appointmentNotOwned);
  if (!ACTIVE_APPOINTMENT_STATUSES.includes(appointment.status)) {
    throw httpError(409, MESSAGES.appointmentInactive);
  }
  if (appointment.doctorId !== doctorId) {
    throw httpError(400, MESSAGES.appointmentOtherDoctor);
  }
}

async function registerToWaitlist({ patientId, userId, input }) {
  const data = parseRegistrationInput(input);

  // A2 — đã chốt: chỉ chặn khi NGÀY KẾT THÚC đã qua; ngày bắt đầu trong quá khứ vẫn nhận
  // (engine ghép chỉ xét slot từ hôm nay). Mốc "hôm nay" lấy theo database.
  const today = await waitlistRepository.currentDate();
  if (data.dateTo < today) throw httpError(400, MESSAGES.rangeEndsInPast);

  const doctor = await doctorRepository.findById(data.doctorId);
  if (!doctor) throw httpError(404, MESSAGES.doctorNotFound);

  if (data.currentAppointmentId) {
    await assertLinkableAppointment(data.currentAppointmentId, {
      patientId,
      doctorId: data.doctorId,
    });
  }

  const limit = maxOpenEntries();
  const client = await getClient();
  let entryId;
  let offerId = null;
  try {
    await client.query("begin");
    await waitlistRepository.lockPatient(client, patientId);

    // A1 — đã chốt: trùng = cùng bác sĩ VÀ khoảng ngày giao nhau với một mục chờ đang mở.
    // An toàn khi gửi song song nhờ lockPatient (mọi đăng ký của cùng bệnh nhân chạy tuần tự).
    const overlapping = await waitlistRepository.findOpenOverlapping(client, {
      patientId,
      doctorId: data.doctorId,
      dateFrom: data.dateFrom,
      dateTo: data.dateTo,
    });
    if (overlapping) throw httpError(409, MESSAGES.duplicate);

    const openCount = await waitlistRepository.countOpenByPatient(client, patientId);
    if (openCount >= limit) {
      throw httpError(409, limitReachedMessage(limit));
    }

    const entry = await waitlistRepository.create(client, {
      patientId,
      doctorId: data.doctorId,
      dateFrom: data.dateFrom,
      dateTo: data.dateTo,
      type: data.type,
      currentAppointmentId: data.currentAppointmentId,
      createdBy: userId,
    });
    // AC-01.7: đã có slot phù hợp thì đề xuất ngay, cùng transaction.
    const offer = await offerService.matchEntry(client, entry.id);
    await client.query("commit");
    entryId = entry.id;
    offerId = offer ? offer.id : null;
  } catch (error) {
    await client.query("rollback");
    // Lưới an toàn: exclusion constraint no_overlapping_open_entries (23P01).
    if (error.code === "23P01") throw httpError(409, MESSAGES.duplicate);
    throw error;
  } finally {
    client.release();
  }

  const entry = await waitlistRepository.findDetailedById(entryId);
  return { ...entry, offer: offerId ? await offerRepository.findDetailedById(offerId) : null };
}

async function listMyWaitlist(patientId) {
  return waitlistRepository.listByPatient(patientId);
}

async function cancelWaitlistEntry({ entryId, user }) {
  const id = toInt(entryId);
  if (!id) throw httpError(404, "Không tìm thấy mục chờ");

  // Kiểm tra tồn tại và quyền sở hữu TRƯỚC khi khóa bất cứ thứ gì,
  // để một bệnh nhân không thể khóa offer của người khác (review RV-01).
  const owned = await waitlistRepository.findDetailedById(id);
  if (!owned) throw httpError(404, "Không tìm thấy mục chờ");
  if (owned.patientId !== user.patientId) throw httpError(403, "Không đủ quyền");

  const client = await getClient();
  try {
    await client.query("begin");
    // Thứ tự khóa D3: slot → offer → mục chờ. Trạng thái được kiểm lại dưới khóa.
    const seen = await offerRepository.findOpenByEntry(client, id);
    if (seen) await slotRepository.findForUpdate(client, seen.slot_id);
    const openOffer = await offerRepository.findOpenByEntryForUpdate(client, id);
    const entry = await waitlistRepository.findForUpdate(client, id);
    if (!waitlistRepository.OPEN_STATUSES.includes(entry.status)) {
      throw httpError(409, "Mục chờ đã kết thúc");
    }
    // Offer vừa được tạo giữa hai lần đọc: để người dùng thử lại thay vì bỏ sót offer.
    if (!openOffer && (await offerRepository.findOpenByEntry(client, id))) {
      throw httpError(409, "Mục chờ vừa có đề xuất mới, vui lòng thử lại");
    }

    if (openOffer) {
      // Bệnh nhân rút khỏi danh sách chờ thì offer đang mở cũng chấm dứt.
      await offerRepository.resolve(client, openOffer.id, {
        status: "cancelled",
        resolvedBy: user.id,
        reason: "Bệnh nhân rút khỏi danh sách chờ",
      });
    }
    await waitlistRepository.close(client, id, "removed");
    if (openOffer) {
      await offerService.matchSlot(client, openOffer.slot_id, { notifyStaffIfEmpty: true });
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return waitlistRepository.findDetailedById(id);
}

module.exports = {
  MESSAGES,
  parseRegistrationInput,
  maxOpenEntries,
  maxRangeDays,
  registerToWaitlist,
  listMyWaitlist,
  cancelWaitlistEntry,
};
