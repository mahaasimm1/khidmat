const express = require('express');
const router = express.Router();
const {
  previewDonation,
  createDonation,
  getMyDonations,
  getDonationTracking,
  updateDonationStatus,
  getMyRecurring,
  cancelRecurring,
  getDonationsByCause,
  getAllDonations,
} = require('../controllers/donations.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

// All donation routes require a logged-in user
router.use(authenticate);

// IMPORTANT: specific routes ('/me', '/recurring/me') must come before
// parameterized ones ('/:id/...') so Express doesn't treat 'me' as an ID.
router.post('/preview', previewDonation);
router.post('/', createDonation);
router.get('/me', getMyDonations);
router.get('/recurring/me', getMyRecurring);
router.delete('/recurring/:id', cancelRecurring);
router.get('/cause/:causeId', requireRole('admin'), getDonationsByCause);
router.get('/:id/tracking', getDonationTracking);
router.patch('/:id/status', requireRole('admin'), updateDonationStatus);
router.get('/', requireRole('admin'), getAllDonations);

module.exports = router;
