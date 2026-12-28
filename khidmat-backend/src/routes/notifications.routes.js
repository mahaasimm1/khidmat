const express = require('express');
const router = express.Router();
const c = require('../controllers/notifications.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', c.listMine);
router.patch('/read-all', c.markAllRead);
router.patch('/:id/read', c.markRead);
router.post('/push-token', c.savePushToken);

module.exports = router;
