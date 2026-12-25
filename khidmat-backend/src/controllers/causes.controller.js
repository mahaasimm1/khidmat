const causes = require('../repositories/causes.repository');
const { serverError } = require('./_errors');

const STATUSES = ['active', 'completed', 'paused']; // NGO cause_status enum
const { CAUSE_DONATION_TYPES } = causes;

function pickCauseFields(body) {
  const f = {};
  for (const k of ['title', 'description', 'category', 'target_amount', 'zakat_eligible', 'donation_type', 'status', 'image_url', 'video_url']) {
    if (body[k] !== undefined) f[k] = body[k];
  }
  return f;
}

function checkCauseFields(f) {
  if (f.target_amount !== undefined && (typeof f.target_amount !== 'number' || f.target_amount < 0)) {
    return 'target_amount must be a non-negative number';
  }
  if (f.donation_type !== undefined && !CAUSE_DONATION_TYPES.includes(f.donation_type)) {
    return `donation_type must be one of: ${CAUSE_DONATION_TYPES.join(', ')}`;
  }
  if (f.status !== undefined && !STATUSES.includes(f.status)) {
    return `status must be one of: ${STATUSES.join(', ')}`;
  }
  return null;
}

async function getCauses(req, res) {
  try {
    return res.status(200).json({ causes: await causes.list() });
  } catch (err) {
    return serverError(res, err);
  }
}

async function getCauseById(req, res) {
  try {
    const cause = await causes.findById(req.params.id);
    if (!cause) return res.status(404).json({ error: 'Cause not found' });
    return res.status(200).json({ cause });
  } catch (err) {
    return serverError(res, err);
  }
}

// Body: { title, target_amount, description?, category?, zakat_eligible?, donation_type?, image_url?, video_url? }
async function createCause(req, res) {
  try {
    const f = pickCauseFields(req.body || {});
    if (!f.title || f.target_amount === undefined) {
      return res.status(400).json({ error: 'title and target_amount are required' });
    }
    const problem = checkCauseFields(f);
    if (problem) return res.status(400).json({ error: problem });

    const cause = await causes.create({ zakat_eligible: false, ...f });
    return res.status(201).json({ cause });
  } catch (err) {
    return serverError(res, err);
  }
}

async function updateCause(req, res) {
  try {
    const f = pickCauseFields(req.body || {});
    const problem = checkCauseFields(f);
    if (problem) return res.status(400).json({ error: problem });

    const cause = await causes.update(req.params.id, f);
    if (!cause) return res.status(404).json({ error: 'Cause not found' });
    return res.status(200).json({ cause });
  } catch (err) {
    return serverError(res, err);
  }
}

async function deleteCause(req, res) {
  try {
    if (!(await causes.remove(req.params.id))) {
      return res.status(404).json({ error: 'Cause not found' });
    }
    return res.status(200).json({ message: 'Cause deleted' });
  } catch (err) {
    // Causes with donations can't be deleted (foreign key): suggest pausing.
    if (err.cause && err.cause.code === '23503') {
      return res.status(409).json({ error: 'This cause has donations, so it can only be paused or completed, not deleted' });
    }
    return serverError(res, err);
  }
}

module.exports = { getCauses, getCauseById, createCause, updateCause, deleteCause };
