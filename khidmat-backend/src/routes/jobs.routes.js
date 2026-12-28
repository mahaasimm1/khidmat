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

// Person B: reminds confirmed volunteers of events today/tomorrow (no double sends).
router.post('/event-reminders', async (req, res) => {
  try {
    const { sendEventReminders } = require('../services/reminders');
    const result = await sendEventReminders({
      events: require('../repositories/events.repository'),
      volunteers: require('../repositories/volunteers.repository'),
      notifications: require('../repositories/notifications.repository'),
      users: require('../repositories/users.repository'),
      notify: require('../services/notify').notify,
    });
    return res.status(200).json(result);
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
