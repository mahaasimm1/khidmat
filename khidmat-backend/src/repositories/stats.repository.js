// Raw rows for the admin dashboard (NGO database, read-only).
const { db, unwrap } = require('./_db');

const PAGE = 1000; // Supabase returns at most 1000 rows per request

async function fetchAll(table, columns, filter = (q) => q) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const batch = unwrap(
      await filter(db.from(table).select(columns)).order('id').range(from, from + PAGE - 1),
      `Error reading ${table}`
    );
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

async function load() {
  const [donations, expenses, recurring, causes] = await Promise.all([
    fetchAll('donations', 'id, donor_id, cause_id, amount, donation_type, status, donated_at'),
    fetchAll('expenses', 'id, cause_id, amount'),
    fetchAll('recurring_donations', 'id, amount', (q) => q.eq('is_active', true)),
    fetchAll('causes', 'id, title, status, goal_amount, raised_amount, category'),
  ]);
  return { donations, expenses, recurring, causes };
}

module.exports = { load };
