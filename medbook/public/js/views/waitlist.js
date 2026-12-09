// Danh sách chờ, đề xuất khung giờ và thông báo (US-01…05).
import { state, labels } from "../state.js";
import { api, el, escapeHtml, today, toast } from "../api.js";
import { dayLabel, empty, onClick } from "../ui.js";

const ENTRY_STATUS = {
  waiting: ["chip--pending", "Đang chờ"],
  offered: ["chip--open", "Có đề xuất"],
  fulfilled: ["chip--done", "Đã đặt được"],
  removed: ["chip--off", "Đã rút"],
  expired: ["chip--off", "Hết hạn"],
};

const reload = () => window.dispatchEvent(new CustomEvent("medbook:reload"));

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function minutesLeft(expiresAt) {
  return Math.max(0, Math.ceil((new Date(expiresAt) - Date.now()) / 60000));
}

function item(title, meta, actions = "") {
  return `
    <li class="rail-card">
      <span class="rail-main">
        <span class="rail-title">${escapeHtml(title)}</span>
        <span class="rail-meta">${escapeHtml(meta)}</span>
      </span>
      <span class="rail-actions">${actions}</span>
    </li>`;
}

const listHtml = (rows, emptyText) =>
  rows.length ? `<ul class="plain-list">${rows.join("")}</ul>` : empty(emptyText);

function setVisible(visible) {
  document.querySelectorAll("[data-waitlist]").forEach((node) => node.classList.toggle("hidden", !visible));
}

export async function initWaitlistForm() {
  if (state.user.role !== "patient") return;
  el("waitFrom").value = today();
  el("waitTo").value = addDays(today(), 6);
  const doctors = await api("/api/doctors");
  el("waitDoctor").innerHTML = doctors
    .map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} · ${escapeHtml(d.specialization)}</option>`)
    .join("");
}

async function loadNotifications(listId) {
  const notes = await api("/api/notifications");
  const unread = notes.filter((n) => !n.readAt).length;
  document.querySelectorAll("[data-unread]").forEach((node) => {
    node.textContent = unread ? `${unread} chưa đọc` : "Đã đọc hết";
  });
  const list = el(listId);
  list.innerHTML = listHtml(
    notes.slice(0, 8).map((n) =>
      item(n.message, n.createdAt, n.readAt ? "" : `<button class="btn btn--quiet btn--sm" data-read="${n.id}">Đã đọc</button>`)),
    "Chưa có thông báo nào.",
  );
  onClick(list, "[data-read]", async (button) => {
    await api(`/api/notifications/${button.dataset.read}/read`, { method: "POST", body: "{}" });
    await loadNotifications(listId);
  });
}

async function loadOffers() {
  const offers = (await api("/api/my-offers")).filter((o) => o.status === "offered");
  const list = el("myOffers");
  list.innerHTML = listHtml(
    offers.map((o) =>
      item(
        `${o.startTime}–${o.endTime} · ${dayLabel(o.date)}`,
        `${o.doctorName} · Phòng ${o.room} · còn ${minutesLeft(o.expiresAt)} phút để phản hồi`,
        `<button class="btn btn--primary btn--sm" data-accept="${o.id}">Chấp nhận</button>
         <button class="btn btn--danger btn--sm" data-decline="${o.id}">Từ chối</button>`,
      )),
    "Chưa có đề xuất nào.",
  );
  const respond = async (id, action, message) => {
    try {
      await api(`/api/offers/${id}/${action}`, { method: "POST", body: "{}" });
      toast(message);
    } finally {
      reload();
    }
  };
  onClick(list, "[data-accept]", (b) => respond(b.dataset.accept, "accept", "Đã nhận khung giờ, chờ nhân viên xác nhận"));
  onClick(list, "[data-decline]", (b) => respond(b.dataset.decline, "decline", "Đã từ chối đề xuất"));
}

async function loadEntries() {
  const [entries, appointments] = await Promise.all([api("/api/my-waitlist"), api("/api/my-appointments")]);

  const select = el("waitAppointment");
  const chosen = select.value;
  select.innerHTML = ['<option value="">Không đổi lịch nào</option>']
    .concat(
      appointments
        .filter((a) => a.status !== "cancelled" && String(a.doctorId) === el("waitDoctor").value)
        .map((a) => `<option value="${a.id}">Đổi từ ${escapeHtml(a.startTime)} ${escapeHtml(a.date)}</option>`),
    )
    .join("");
  select.value = [...select.options].some((o) => o.value === chosen) ? chosen : "";

  const list = el("myWaitlist");
  list.innerHTML = listHtml(
    entries.map((e) => {
      const [chip, text] = ENTRY_STATUS[e.status];
      const open = e.status === "waiting" || e.status === "offered";
      return item(
        e.doctorName,
        `${e.dateFrom} → ${e.dateTo} · ${e.type ? labels[e.type] : "Hình thức nào cũng được"}`,
        `<span class="chip ${chip}">${text}</span>
         ${open ? `<button class="btn btn--danger btn--sm" data-leave="${e.id}">Rút</button>` : ""}`,
      );
    }),
    "Bạn chưa đăng ký chờ bác sĩ nào.",
  );
  onClick(list, "[data-leave]", async (button) => {
    await api(`/api/waitlist/${button.dataset.leave}/cancel`, { method: "POST", body: "{}" });
    toast("Đã rút khỏi danh sách chờ");
    reload();
  });
}

/** API trả 404 khi WAITLIST_ENABLED tắt → ẩn toàn bộ phần danh sách chờ. */
export async function loadWaitlist() {
  try {
    if (state.user.role === "patient") {
      await Promise.all([loadOffers(), loadEntries(), loadNotifications("myNotifications")]);
    } else {
      await loadNotifications("staffNotifications");
    }
    setVisible(true);
  } catch (error) {
    if (error.message !== "Không tìm thấy API") throw error;
    setVisible(false);
  }
}

export async function joinWaitlist(event) {
  event.preventDefault();
  const created = await api("/api/waitlist", {
    method: "POST",
    body: JSON.stringify({
      doctorId: Number(el("waitDoctor").value),
      dateFrom: el("waitFrom").value,
      dateTo: el("waitTo").value,
      type: el("waitType").value || undefined,
      currentAppointmentId: el("waitAppointment").value || undefined,
    }),
  });
  toast(created.offer ? "Có ngay khung giờ phù hợp, xem mục Đề xuất cho tôi" : "Đã vào danh sách chờ");
  reload();
}
