// T07 — AC-06.5: quét offer quá hạn. Chỉ chạy định kỳ từ start() (SR-11); test gọi runSweepOnce().
const offerRepository = require("../repositories/offerRepository");
const waitlistRepository = require("../repositories/waitlistRepository");
const offerService = require("./offerService");
const config = require("../config/waitlist");

async function runSweepOnce() {
  if (!config.isEnabled()) return { expiredOffers: 0, expiredEntries: 0 };
  let expiredOffers = 0;
  for (const due of await offerRepository.listDueIds()) {
    try {
      if (await offerService.expire(due.id, due.slot_id)) expiredOffers += 1;
    } catch (error) {
      console.error(`[waitlist] không xử lý được offer ${due.id}`, error);
    }
  }
  const expiredEntries = await waitlistRepository.expirePastEntries();
  return { expiredOffers, expiredEntries };
}

function startSweeper() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runSweepOnce();
    } catch (error) {
      console.error("[waitlist] sweeper lỗi", error);
    } finally {
      running = false;
    }
  }, config.sweepIntervalSeconds() * 1000);
  timer.unref();
  return timer;
}

module.exports = { runSweepOnce, startSweeper };
