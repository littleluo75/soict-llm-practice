const express = require("express");
const notificationService = require("../services/notificationService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireWaitlistEnabled } = require("../middleware/requireWaitlistEnabled");

const router = express.Router();

const signedIn = [requireWaitlistEnabled, demoAuth];

router.get("/notifications", ...signedIn, async (req, res, next) => {
  try {
    res.json({ data: await notificationService.list(req.user.id, { unread: req.query.unread }) });
  } catch (error) {
    next(error);
  }
});

router.post("/notifications/:id/read", ...signedIn, async (req, res, next) => {
  try {
    res.json({ data: await notificationService.markRead(req.params.id, req.user) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
