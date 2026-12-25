const express = require('express');
const router = express.Router();
const { listRules, createRule, updateRule, deleteRule } = require('../controllers/money.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

// Allocation rules are admin-only.
router.use(authenticate, requireRole('admin'));

router.get('/', listRules);
router.post('/', createRule);
router.put('/:id', updateRule);
router.delete('/:id', deleteRule);

module.exports = router;
