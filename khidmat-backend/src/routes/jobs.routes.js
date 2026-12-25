// Admin-triggered background jobs. Person B adds POST /event-reminders here.
const express = require('express');
const router = express.Router();
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { runRecurring } = require('../services/donations.service');
const { serverError } = require('../controllers/_errors');

router.use(authenticate, requireRole('admin'));

// Creates this month's (pending) donation for every recurring schedule that is due.
router.post('/run-recurring', async (req, res) => {
  try {
    return res.status(200).json(await runRecurring());
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
