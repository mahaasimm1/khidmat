// Money-side tables.
//  - NGO database: recurring_donations, expenses, donation_utilizations
//  - Our extras database: app_allocation_rules
const { db, extras, unwrap, num } = require('./_db');

// ---------------- Allocation rules (extras DB) ----------------
const RULE_COLUMNS = 'id, name, cause_id, category, priority, zakat_only, active, created_at';

const rules = {
  async list() {
    return unwrap(
      await extras.from('app_allocation_rules').select(RULE_COLUMNS).order('priority', { ascending: false }),
      'Error fetching allocation rules'
    );
  },
  async listActive() {
    return unwrap(
      await extras.from('app_allocation_rules').select(RULE_COLUMNS).eq('active', true),
      'Error fetching allocation rules'
    );
  },
  async create(fields) {
    return unwrap(
      await extras.from('app_allocation_rules').insert([fields]).select(RULE_COLUMNS).single(),
      'Error creating allocation rule'
    );
  },
  async update(id, updates) {
    return unwrap(
      await extras.from('app_allocation_rules').update(updates).eq('id', id).select(RULE_COLUMNS).maybeSingle(),
      'Error updating allocation rule'
    );
  },
  async remove(id) {
    const row = unwrap(
      await extras.from('app_allocation_rules').delete().eq('id', id).select('id').maybeSingle(),
      'Error deleting allocation rule'
    );
    return !!row;
  },
};

// ---------------- Recurring donations (NGO DB) ----------------
const RECUR_COLUMNS = 'id, donor_id, cause_id, amount, donation_type, next_charge_date, is_active, created_at';

function recurToApi(r) {
  return {
    id: r.id,
    donor_id: r.donor_id,
    cause_id: r.cause_id,
    cause_title: r.causes ? r.causes.title : r.cause_id ? null : 'Where most needed',
    amount: num(r.amount),
    type: r.donation_type,
    interval: 'monthly',
    next_charge_date: r.next_charge_date,
    active: r.is_active,
    created_at: r.created_at,
  };
}

const recurring = {
  async create({ donor_id, cause_id, amount, donation_type, next_charge_date }) {
    const row = unwrap(
      await db
        .from('recurring_donations')
        .insert([{ donor_id, cause_id, amount, donation_type, next_charge_date, is_active: true }])
        .select(`${RECUR_COLUMNS}, causes(title)`)
        .single(),
      'Error saving recurring donation'
    );
    return recurToApi(row);
  },
  async listByDonor(donorId) {
    const rows = unwrap(
      await db
        .from('recurring_donations')
        .select(`${RECUR_COLUMNS}, causes(title)`)
        .eq('donor_id', donorId)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      'Error fetching recurring donations'
    );
    return rows.map(recurToApi);
  },
  async cancel(id, donorId) {
    const row = unwrap(
      await db
        .from('recurring_donations')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('donor_id', donorId)
        .eq('is_active', true)
        .select('id')
        .maybeSingle(),
      'Error cancelling recurring donation'
    );
    return !!row;
  },
  // Active schedules whose next charge date is today or earlier.
  async listDue(today) {
    const rows = unwrap(
      await db
        .from('recurring_donations')
        .select(RECUR_COLUMNS)
        .eq('is_active', true)
        .lte('next_charge_date', today),
      'Error fetching due recurring donations'
    );
    return rows.map(recurToApi);
  },
  async setNextChargeDate(id, date) {
    unwrap(
      await db
        .from('recurring_donations')
        .update({ next_charge_date: date, updated_at: new Date().toISOString() })
        .eq('id', id),
      'Error updating recurring donation'
    );
  },
};

// ---------------- Expenses + donation utilizations (NGO DB) ----------------
const EXPENSE_COLUMNS = 'id, cause_id, event_id, vendor_name, purpose, amount, ntn_number, payment_date, notes, created_at';
const UTIL_COLUMNS = 'id, donation_id, expense_id, description, utilized_amount, utilization_date, proof_url, created_at';

const expenseToApi = (e) => ({ ...e, amount: num(e.amount) });
const utilToApi = (u) => ({
  id: u.id,
  donation_id: u.donation_id,
  expense_id: u.expense_id,
  description: u.description,
  amount: num(u.utilized_amount),
  date: u.utilization_date,
  proof_url: u.proof_url,
  vendor_name: u.expenses ? u.expenses.vendor_name : null,
  purpose: u.expenses ? u.expenses.purpose : null,
  created_at: u.created_at,
});

const expenses = {
  async create(fields) {
    const row = unwrap(
      await db.from('expenses').insert([fields]).select(EXPENSE_COLUMNS).single(),
      'Error saving expense'
    );
    return expenseToApi(row);
  },
  async listByCause(causeId) {
    const rows = unwrap(
      await db
        .from('expenses')
        .select(EXPENSE_COLUMNS)
        .eq('cause_id', causeId)
        .order('payment_date', { ascending: false }),
      'Error fetching expenses'
    );
    return rows.map(expenseToApi);
  },
};

const utilizations = {
  async createMany(rows) {
    if (!rows.length) return [];
    const saved = unwrap(
      await db.from('donation_utilizations').insert(rows).select(UTIL_COLUMNS),
      'Error saving donation utilizations'
    );
    return saved.map(utilToApi);
  },
  async listByDonation(donationId) {
    const rows = unwrap(
      await db
        .from('donation_utilizations')
        .select(`${UTIL_COLUMNS}, expenses(vendor_name, purpose)`)
        .eq('donation_id', donationId)
        .order('utilization_date', { ascending: true }),
      'Error fetching donation utilizations'
    );
    return rows.map(utilToApi);
  },
};

module.exports = { rules, recurring, expenses, utilizations };
