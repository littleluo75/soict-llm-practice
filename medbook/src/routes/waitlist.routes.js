const express = require("express");
const waitlistService = require("../services/waitlistService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const { requireWaitlistEnabled } = require("../middleware/requireWaitlistEnabled");

const router = express.Router();

const patientOnly = [requireWaitlistEnabled, demoAuth, requireRole("patient")];

router.post("/waitlist", ...patientOnly, async (req, res, next) => {
  try {
    const entry = await waitlistService.registerToWaitlist({
      patientId: req.user.patientId,
      userId: req.user.id,
      input: req.body || {},
    });
    res.status(201).json({ data: entry });
  } catch (error) {
    next(error);
  }
});

router.get("/my-waitlist", ...patientOnly, async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.listMyWaitlist(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.post("/waitlist/:id/cancel", ...patientOnly, async (req, res, next) => {
  try {
    res.json({
      data: await waitlistService.cancelWaitlistEntry({
        entryId: req.params.id,
        user: req.user,
      }),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
