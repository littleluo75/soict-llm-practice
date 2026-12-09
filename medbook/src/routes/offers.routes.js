const express = require("express");
const offerService = require("../services/offerService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const { requireWaitlistEnabled } = require("../middleware/requireWaitlistEnabled");

const router = express.Router();

const patientOnly = [requireWaitlistEnabled, demoAuth, requireRole("patient")];

router.get("/my-offers", ...patientOnly, async (req, res, next) => {
  try {
    res.json({ data: await offerService.listMyOffers(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/accept", ...patientOnly, async (req, res, next) => {
  try {
    res.json({ data: await offerService.accept({ offerId: req.params.id, user: req.user }) });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/decline", ...patientOnly, async (req, res, next) => {
  try {
    res.json({ data: await offerService.decline({ offerId: req.params.id, user: req.user }) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
