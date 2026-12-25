// Numbers for the admin dashboard, from raw NGO rows (pure function, unit-tested).
// "Raised" = money the NGO has actually received: donations with status
// received or utilized (app donations stay pending until an admin confirms them).

const CONFIRMED = new Set(['received', 'utilized']);
const TYPES = ['zakat', 'sadaqah', 'general'];
const round2 = (n) => Math.round(n * 100) / 100;
const num = (v) => Number(v) || 0;

// "2026-12" for the month a date falls in (UTC).
const monthKey = (d) => new Date(d).toISOString().slice(0, 7);

function lastMonths(now, count) {
  const out = [];
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  for (let i = count - 1; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(m.toISOString().slice(0, 7));
  }
  return out;
}

function computeStats({ donations = [], expenses = [], recurring = [], causes = [] }, { now = new Date(), months = 6 } = {}) {
  const confirmed = donations.filter((d) => CONFIRMED.has(d.status));
  const pending = donations.filter((d) => d.status === 'pending');

  const raised = round2(confirmed.reduce((s, d) => s + num(d.amount), 0));
  const spent = round2(expenses.reduce((s, e) => s + num(e.amount), 0));

  const byType = TYPES.map((type) => {
    const rows = confirmed.filter((d) => d.donation_type === type);
    return { type, amount: round2(rows.reduce((s, d) => s + num(d.amount), 0)), count: rows.length };
  });

  const spentByCause = {};
  for (const e of expenses) if (e.cause_id != null) spentByCause[e.cause_id] = (spentByCause[e.cause_id] || 0) + num(e.amount);
  const pendingByCause = {};
  for (const d of pending) pendingByCause[d.cause_id] = (pendingByCause[d.cause_id] || 0) + num(d.amount);

  const causeRows = causes
    .map((c) => {
      const target = num(c.goal_amount);
      const raisedC = num(c.raised_amount);
      return {
        id: c.id,
        title: c.title,
        status: c.status,
        category: c.category || null,
        target_amount: target,
        raised_amount: raisedC,
        pending_amount: round2(pendingByCause[c.id] || 0),
        spent: round2(spentByCause[c.id] || 0),
        percent: target > 0 ? Math.min(Math.round((raisedC / target) * 100), 100) : null,
      };
    })
    // Active causes first, then by how far they are from their goal (furthest first)
    .sort((a, b) => (a.status === 'active') === (b.status === 'active') ? (a.percent ?? 101) - (b.percent ?? 101) : a.status === 'active' ? -1 : 1);

  const keys = lastMonths(now, months);
  const monthly = keys.map((month) => {
    const rows = confirmed.filter((d) => d.donated_at && monthKey(d.donated_at) === month);
    return { month, amount: round2(rows.reduce((s, d) => s + num(d.amount), 0)), count: rows.length };
  });

  return {
    totals: {
      raised,
      spent,
      unspent: round2(Math.max(raised - spent, 0)),
      pending_amount: round2(pending.reduce((s, d) => s + num(d.amount), 0)),
      pending_count: pending.length,
      donations_count: confirmed.length,
      donors_count: new Set(confirmed.map((d) => d.donor_id)).size,
      active_causes: causes.filter((c) => c.status === 'active').length,
    },
    by_type: byType,
    causes: causeRows,
    monthly,
    recurring: {
      active_count: recurring.length,
      monthly_amount: round2(recurring.reduce((s, r) => s + num(r.amount), 0)),
    },
  };
}

module.exports = { computeStats };
