// Donation flow on the NGO database:
//   1. Donor gives (app)            -> donations row(s), status "pending"
//   2. Admin confirms money arrived -> status "received", cause raised_amount += amount
//   3. Admin records an expense     -> donation_utilizations rows (oldest received
//                                      donations first); fully used -> "utilized"
// No payment gateway: step 2 is the NGO checking its bank/cash (see PLAN.md).
const causes = require('../repositories/causes.repository');
const donations = require('../repositories/donations.repository');
const users = require('../repositories/users.repository');
const money = require('../repositories/money.repository');
const { allocate } = require('./allocation');

// The status at which a donation counts towards causes.raised_amount.
// Ask the NGO how the website does it; change only here.
const RAISED_COUNTS_WHEN = 'received';

// notify() is written by Person B (src/services/notify.js).
// Until it exists, notifications are skipped so donations still work.
function getNotify() {
  try {
    return require('./notify').notify;
  } catch {
    return async () => {};
  }
}
async function safeNotify(...args) {
  try {
    await getNotify()(...args);
  } catch (err) {
    console.error('notify failed (the action itself was saved):', err);
  }
}

const rs = (n) => `Rs ${Number(n).toLocaleString('en-PK')}`;

// Works out the split without saving anything. Throws AllocationError (.status).
async function planAllocation({ causeId, amount, donationType }) {
  const isZakat = donationType === 'zakat';
  const causeList = causeId ? [await causes.findById(causeId)].filter(Boolean) : await causes.listActive();
  const rules = causeId ? [] : await money.rules.listActive();
  const { allocations } = allocate({
    amount,
    isZakat,
    causeId: causeId ? Number(causeId) : null,
    causes: causeList,
    rules,
  });
  const titles = Object.fromEntries(causeList.map((c) => [c.id, c.title]));
  return allocations.map((a) => ({ ...a, cause_title: titles[a.cause_id] || null }));
}

// Creates one pending donation per cause in the split.
async function recordDonation({ userId, donorId, causeId = null, amount, donationType }) {
  const parts = await planAllocation({ causeId, amount, donationType });

  const created = [];
  for (const [i, part] of parts.entries()) {
    created.push(
      await donations.create({
        donor_id: donorId,
        cause_id: part.cause_id,
        amount: part.amount,
        donation_type: donationType,
        status: 'pending',
        notes: causeId ? 'Via Khidmat app' : `Via Khidmat app: "where most needed" (${i + 1} of ${parts.length}, total ${rs(amount)})`,
      })
    );
  }

  const where = parts.length === 1 ? parts[0].cause_title : `${parts.length} causes`;
  await safeNotify(
    userId,
    'donation_pledged',
    'Donation recorded',
    `Your ${donationType} donation of ${rs(amount)} to ${where} is recorded. We'll confirm when it's received.`,
    { donation_id: created[0].id, cause_id: created[0].cause_id }
  );

  return { donations: created, allocations: parts };
}

// Admin confirms a pending donation was received.
async function markReceived(donation) {
  const updated = await donations.setStatus(donation.id, 'received');
  if (RAISED_COUNTS_WHEN === 'received') {
    await causes.incrementRaised(donation.cause_id, donation.amount);
  }
  if (updated.user_id) {
    await safeNotify(
      updated.user_id,
      'donation_confirmed',
      'Donation received',
      `JazakAllah! Your donation of ${rs(donation.amount)} to ${updated.cause_title} has been received.`,
      { donation_id: donation.id, cause_id: donation.cause_id }
    );
  }
  return updated;
}

// Records an expense for a cause and spends received donations on it, oldest
// first. Returns what was used; unassigned_amount > 0 means the expense was
// bigger than the unspent received money.
async function recordExpense({ causeId, adminUserId, vendor_name, purpose, amount, payment_date, notes, ntn_number, proof_url }) {
  const expense = await money.expenses.create({
    cause_id: causeId,
    vendor_name,
    purpose,
    amount,
    payment_date,
    notes: notes || null,
    ntn_number: ntn_number || null,
  });

  const adminId = await users.adminIdForUser(adminUserId);
  const spendable = await donations.listSpendable(causeId);

  let leftPaisa = Math.round(amount * 100);
  const rows = [];
  const fullyUsed = [];
  for (const d of spendable) {
    if (leftPaisa <= 0) break;
    const take = Math.min(leftPaisa, Math.round(d.left * 100));
    if (take <= 0) continue;
    rows.push({
      donation_id: d.id,
      expense_id: expense.id,
      description: purpose,
      utilized_amount: take / 100,
      utilization_date: payment_date,
      proof_url: proof_url || null,
      created_by: adminId,
    });
    if (take >= Math.round(d.left * 100)) fullyUsed.push(d.id);
    leftPaisa -= take;
    d.usedNow = take / 100;
  }

  try {
    await money.utilizations.createMany(rows);
  } catch (err) {
    err.message = `Expense ${expense.id} was saved but linking it to donations failed: ${err.message}`;
    throw err;
  }
  for (const id of fullyUsed) await donations.setStatus(id, 'utilized');

  // Tell each donor how much of their money was used.
  const used = spendable.filter((d) => d.usedNow);
  const userByDonor = await users.userIdsForDonors([...new Set(used.map((d) => d.donor_id))]);
  for (const d of used) {
    if (!userByDonor[d.donor_id]) continue;
    await safeNotify(
      userByDonor[d.donor_id],
      'fund_utilized',
      'Your donation was put to use',
      `${rs(d.usedNow)} of your donation was spent on: ${purpose}`,
      { donation_id: d.id, cause_id: causeId }
    );
  }

  return {
    expense,
    donations_used: rows.length,
    donations_fully_utilized: fullyUsed.length,
    donors_notified: Object.keys(userByDonor).length,
    unassigned_amount: leftPaisa / 100,
  };
}

// Creates this month's donation for every recurring schedule that is due.
async function runRecurring(today = new Date()) {
  const day = today.toISOString().slice(0, 10);
  const due = await money.recurring.listDue(day);
  const userByDonor = await users.userIdsForDonors([...new Set(due.map((r) => r.donor_id))]);
  const results = { processed: 0, failed: [] };

  for (const r of due) {
    try {
      await recordDonation({
        userId: userByDonor[r.donor_id],
        donorId: r.donor_id,
        causeId: r.cause_id,
        amount: r.amount,
        donationType: r.type,
      });
      const next = new Date(`${r.next_charge_date || day}T00:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1);
      await money.recurring.setNextChargeDate(r.id, next.toISOString().slice(0, 10));
      results.processed += 1;
    } catch (err) {
      console.error(`Recurring donation ${r.id} failed:`, err.cause || err);
      results.failed.push({ id: r.id, error: err.message });
    }
  }
  return results;
}

module.exports = { planAllocation, recordDonation, markReceived, recordExpense, runRecurring, safeNotify };
