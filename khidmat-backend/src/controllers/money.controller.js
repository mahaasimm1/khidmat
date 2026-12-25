// Expenses (what a cause's money was spent on) and allocation rules.
const causes = require('../repositories/causes.repository');
const money = require('../repositories/money.repository');
const { recordExpense } = require('../services/donations.service');
const { serverError } = require('./_errors');

// ================= Expenses =================

// GET /causes/:id/expenses  (any logged-in user: donors see this too)
async function getExpenses(req, res) {
  try {
    const cause = await causes.findById(req.params.id);
    if (!cause) return res.status(404).json({ error: 'Cause not found' });
    const expenses = await money.expenses.listByCause(cause.id);
    const total = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;
    return res.status(200).json({ expenses, total_spent: total, raised_amount: cause.raised_amount });
  } catch (err) {
    return serverError(res, err);
  }
}

// POST /causes/:id/expenses  (admin)
// Body: { vendor_name, purpose, amount, payment_date?: "YYYY-MM-DD", notes?, ntn_number?, proof_url? }
// Saves the expense, spends received donations on it (oldest first) and tells those donors.
async function createExpense(req, res) {
  try {
    const { vendor_name, purpose, amount, payment_date, notes, ntn_number, proof_url } = req.body || {};
    if (typeof amount !== 'number' || !(amount > 0)) {
      return res.status(400).json({ error: 'amount must be a positive number' });
    }
    if (!vendor_name || !String(vendor_name).trim() || !purpose || !String(purpose).trim()) {
      return res.status(400).json({ error: 'vendor_name and purpose are required' });
    }
    if (payment_date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(payment_date)) {
      return res.status(400).json({ error: 'payment_date must be YYYY-MM-DD' });
    }
    if (ntn_number !== undefined && ntn_number !== null && !/^\d+$/.test(String(ntn_number))) {
      return res.status(400).json({ error: 'ntn_number must be digits only' });
    }

    const cause = await causes.findById(req.params.id);
    if (!cause) return res.status(404).json({ error: 'Cause not found' });

    const result = await recordExpense({
      causeId: cause.id,
      adminUserId: req.user.id,
      vendor_name: String(vendor_name).trim(),
      purpose: String(purpose).trim(),
      amount,
      payment_date: payment_date || new Date().toISOString().slice(0, 10),
      notes,
      ntn_number: ntn_number ? Number(ntn_number) : null,
      proof_url,
    });
    return res.status(201).json(result);
  } catch (err) {
    return serverError(res, err);
  }
}

// ================= Allocation rules (admin) =================

// Checks a rule body. partial=true for updates.
function parseRule(body, partial) {
  const { name, cause_id, category, priority, zakat_only, active } = body || {};
  const out = {};
  if (name !== undefined) out.name = String(name).trim();
  if (cause_id !== undefined) out.cause_id = cause_id || null;
  if (category !== undefined) out.category = category || null;
  if (priority !== undefined) out.priority = priority;
  if (zakat_only !== undefined) out.zakat_only = !!zakat_only;
  if (active !== undefined) out.active = !!active;

  if (!partial && !out.name) return { error: 'name is required' };
  if (!partial && !out.cause_id && !out.category) {
    return { error: 'a rule needs a cause_id or a category' };
  }
  if (out.priority !== undefined && !(Number.isInteger(out.priority) && out.priority >= 1 && out.priority <= 5)) {
    return { error: 'priority must be a whole number from 1 (normal) to 5 (urgent)' };
  }
  return { rule: out };
}

async function listRules(req, res) {
  try {
    return res.status(200).json({ rules: await money.rules.list() });
  } catch (err) {
    return serverError(res, err);
  }
}

async function createRule(req, res) {
  const { rule, error } = parseRule(req.body, false);
  if (error) return res.status(400).json({ error });
  try {
    if (rule.cause_id && !(await causes.findById(rule.cause_id))) {
      return res.status(400).json({ error: 'cause_id does not match any existing cause' });
    }
    return res.status(201).json({ rule: await money.rules.create(rule) });
  } catch (err) {
    return serverError(res, err);
  }
}

async function updateRule(req, res) {
  const { rule, error } = parseRule(req.body, true);
  if (error) return res.status(400).json({ error });
  try {
    const updated = await money.rules.update(req.params.id, rule);
    if (!updated) return res.status(404).json({ error: 'Rule not found' });
    return res.status(200).json({ rule: updated });
  } catch (err) {
    return serverError(res, err);
  }
}

async function deleteRule(req, res) {
  try {
    if (!(await money.rules.remove(req.params.id))) {
      return res.status(404).json({ error: 'Rule not found' });
    }
    return res.status(200).json({ message: 'Rule deleted' });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = {
  getExpenses,
  createExpense,
  listRules,
  createRule,
  updateRule,
  deleteRule,
  parseRule,
};
