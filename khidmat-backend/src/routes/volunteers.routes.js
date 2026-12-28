const express = require('express');
const router = express.Router();
const c = require('../controllers/volunteers.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/me', c.getMyProfile);
router.put('/me', c.updateMyProfile);
router.get('/me/assignments', c.getMyAssignments);

router.get('/', requireRole('admin'), c.listVolunteers);

module.exports = router;
