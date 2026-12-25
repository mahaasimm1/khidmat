const express = require('express');
const router = express.Router();
const {
  getCauses,
  getCauseById,
  createCause,
  updateCause,
  deleteCause
} = require('../controllers/causes.controller');
const { getExpenses, createExpense } = require('../controllers/money.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

// All causes routes require a logged-in user
router.use(authenticate);

router.get('/', getCauses);
router.get('/:id', getCauseById);
router.get('/:id/expenses', getExpenses);

// Admin-only write operations
router.post('/', requireRole('admin'), createCause);
router.put('/:id', requireRole('admin'), updateCause);
router.delete('/:id', requireRole('admin'), deleteCause);
router.post('/:id/expenses', requireRole('admin'), createExpense);

module.exports = router;