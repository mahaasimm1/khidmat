const express = require('express');
const router = express.Router();
const {
  getEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent
} = require('../controllers/events.controller');
const v = require('../controllers/volunteers.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

// All events routes require a logged-in user
router.use(authenticate);

router.get('/', getEvents);
router.get('/:id', getEventById);

// Admin-only write operations
router.post('/', requireRole('admin'), createEvent);
router.put('/:id', requireRole('admin'), updateEvent);
router.delete('/:id', requireRole('admin'), deleteEvent);

// Volunteers (Person B)
router.post('/:id/apply', v.applyToEvent);
router.delete('/:id/apply', v.withdrawFromEvent);
router.put('/:id/requirements', requireRole('admin'), v.setRequirements);
router.get('/:id/matches', requireRole('admin'), v.getMatches);
router.get('/:id/registrations', requireRole('admin'), v.getRegistrations);
router.post('/:id/assign', requireRole('admin'), v.assignVolunteer);
router.patch('/:id/registrations/:regId', requireRole('admin'), v.updateRegistration);

module.exports = router;