const donations = require('../repositories/donations.repository');
const users = require('../repositories/users.repository');
const money = require('../repositories/money.repository');
const { planAllocation, recordDonation, markReceived } = require('../services/donations.service');
const { serverError } = require('./_errors');

const DONATION_TYPES = ['general', 'zakat', 'sadaqah']; // NGO donation_type enum

// Reads and checks a donation body (POST /donations and /preview).
// Body: { cause_id?, amount, type?: general|zakat|sadaqah, recurring?: boolean }
// Old clients may send type "one_time" (= general) or "recurring" (+ is_zakat).
function parseDonationBody(body) {
  const { cause_id, amount, type, recurring, is_zakat } = body || {};

  if (amount === undefined) return { error: 'amount is required' };
  if (typeof amount !== 'number' || !(amount > 0)) return { error: 'amount must be a positive number' };
  if (cause_id !== undefined && cause_id !== null && !/^\d+$/.test(String(cause_id))) {
    return { error: 'cause_id must be a cause id' };
  }

  let donationType;
  if (type === undefined || type === 'one_time') donationType = 'general';
  else if (type === 'recurring') donationType = is_zakat ? 'zakat' : 'general';
  else if (DONATION_TYPES.includes(type)) donationType = type;
  else return { error: `type must be one of: ${DONATION_TYPES.join(', ')}` };

  return {
    causeId: cause_id ? Number(cause_id) : null, // null = "where most needed"
    amount,
    donationType,
    recurring: recurring === true || type === 'recurring',
  };
}

function sendAllocationError(res, err) {
  if (err.name === 'AllocationError') return res.status(err.status).json({ error: err.message });
  return serverError(res, err);
}

async function requireDonorId(req, res) {
  const donorId = await users.donorIdForUser(req.user.id);
  if (!donorId) res.status(403).json({ error: 'Only donor accounts can do this' });
  return donorId;
}

// ---------- PREVIEW: how a donation would be split (nothing saved) ----------
async function previewDonation(req, res) {
  const parsed = parseDonationBody(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    return res.status(200).json({ allocations: await planAllocation(parsed) });
  } catch (err) {
    return sendAllocationError(res, err);
  }
}

// ---------- CREATE DONATION ----------
// No cause_id = "where most needed": one pending donation per cause in the split.
// recurring: true also saves a monthly schedule; this call is the first month.
async function createDonation(req, res) {
  const parsed = parseDonationBody(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const donorId = await requireDonorId(req, res);
    if (!donorId) return;

    const result = await recordDonation({ userId: req.user.id, donorId, ...parsed });

    let recurringDonation = null;
    if (parsed.recurring) {
      const next = new Date();
      next.setMonth(next.getMonth() + 1);
      recurringDonation = await money.recurring.create({
        donor_id: donorId,
        cause_id: parsed.causeId,
        amount: parsed.amount,
        donation_type: parsed.donationType,
        next_charge_date: next.toISOString().slice(0, 10),
      });
    }

    return res.status(201).json({
      donation: result.donations[0], // kept for older clients
      donations: result.donations,
      allocations: result.allocations,
      recurring: recurringDonation,
    });
  } catch (err) {
    return sendAllocationError(res, err);
  }
}

// ---------- MY DONATIONS ----------
async function getMyDonations(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    if (!donorId) return res.status(200).json({ donations: [] });
    return res.status(200).json({ donations: await donations.listByDonor(donorId) });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- TRACK ONE DONATION: where did the money go? (owner or admin) ----------
async function getDonationTracking(req, res) {
  try {
    const donation = await donations.findById(req.params.id);
    if (!donation) return res.status(404).json({ error: 'Donation not found' });
    if (donation.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only track your own donations' });
    }

    const utilizations = await money.utilizations.listByDonation(donation.id);
    const utilized = Math.round(utilizations.reduce((s, u) => s + u.amount, 0) * 100) / 100;
    const remaining = Math.max(Math.round((donation.amount - utilized) * 100) / 100, 0);

    return res.status(200).json({
      donation,
      utilizations,
      summary: {
        amount: donation.amount,
        utilized,
        remaining,
        percent_utilized: donation.amount > 0 ? Math.min(Math.round((utilized / donation.amount) * 100), 100) : 0,
      },
      // pending -> received -> utilized
      steps: [
        { status: 'pending', label: 'Donation recorded', done: true, at: donation.created_at },
        { status: 'received', label: 'Received by the NGO', done: donation.status !== 'pending' },
        { status: 'utilized', label: 'Fully spent on the cause', done: donation.status === 'utilized' },
      ],
    });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- ADMIN: confirm a donation was received ----------
// PATCH /donations/:id/status  { status: "received" }
async function updateDonationStatus(req, res) {
  try {
    const { status } = req.body || {};
    if (status !== 'received') {
      return res.status(400).json({ error: 'Only status "received" can be set here; "utilized" is set by recording expenses' });
    }
    const donation = await donations.findById(req.params.id);
    if (!donation) return res.status(404).json({ error: 'Donation not found' });
    if (donation.status !== 'pending') {
      return res.status(409).json({ error: `Donation is already ${donation.status}` });
    }
    return res.status(200).json({ donation: await markReceived(donation) });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- MY RECURRING DONATIONS ----------
async function getMyRecurring(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    if (!donorId) return res.status(200).json({ recurring: [] });
    return res.status(200).json({ recurring: await money.recurring.listByDonor(donorId) });
  } catch (err) {
    return serverError(res, err);
  }
}

async function cancelRecurring(req, res) {
  try {
    const donorId = await requireDonorId(req, res);
    if (!donorId) return;
    if (!(await money.recurring.cancel(req.params.id, donorId))) {
      return res.status(404).json({ error: 'Recurring donation not found' });
    }
    return res.status(200).json({ message: 'Recurring donation cancelled' });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- ADMIN LISTS ----------
async function getDonationsByCause(req, res) {
  try {
    return res.status(200).json({ donations: await donations.listByCause(req.params.causeId) });
  } catch (err) {
    return serverError(res, err);
  }
}

async function getAllDonations(req, res) {
  try {
    return res.status(200).json({ donations: await donations.listAll() });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = {
  previewDonation,
  createDonation,
  getMyDonations,
  getDonationTracking,
  updateDonationStatus,
  getMyRecurring,
  cancelRecurring,
  getDonationsByCause,
  getAllDonations,
  parseDonationBody,
};
