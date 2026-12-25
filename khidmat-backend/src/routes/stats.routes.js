// Admin dashboard numbers. GET /api/stats
const express = require('express');
const router = express.Router();
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const statsRepo = require('../repositories/stats.repository');
const { computeStats } = require('../services/stats');
const { serverError } = require('../controllers/_errors');

router.get('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    return res.status(200).json(computeStats(await statsRepo.load()));
  } catch (err) {
    return serverError(res, err);
  }
});

module.exports = router;
