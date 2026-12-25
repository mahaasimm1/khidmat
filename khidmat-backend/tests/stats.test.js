const test = require('node:test');
const assert = require('node:assert/strict');
const { computeStats } = require('../src/services/stats');

const now = new Date('2026-12-25T12:00:00Z');
const data = {
  causes: [
    { id: 1, title: 'Water', status: 'active', goal_amount: '1000', raised_amount: '600' },
    { id: 2, title: 'Books', status: 'active', goal_amount: '1000', raised_amount: '100' },
    { id: 3, title: 'Old', status: 'completed', goal_amount: '500', raised_amount: '500' },
  ],
  donations: [
    { id: 1, donor_id: 7, cause_id: 1, amount: '400', donation_type: 'zakat', status: 'received', donated_at: '2026-12-01T10:00:00Z' },
    { id: 2, donor_id: 7, cause_id: 1, amount: '200', donation_type: 'general', status: 'utilized', donated_at: '2026-10-15T10:00:00Z' },
    { id: 3, donor_id: 8, cause_id: 2, amount: '100', donation_type: 'sadaqah', status: 'received', donated_at: '2026-12-20T10:00:00Z' },
    { id: 4, donor_id: 9, cause_id: 2, amount: '50.5', donation_type: 'general', status: 'pending', donated_at: '2026-12-24T10:00:00Z' },
    { id: 5, donor_id: 9, cause_id: 3, amount: '500', donation_type: 'general', status: 'received', donated_at: '2025-01-01T10:00:00Z' },
  ],
  expenses: [{ id: 1, cause_id: 1, amount: '250' }],
  recurring: [{ id: 1, amount: '1000' }, { id: 2, amount: '500' }],
};

test('totals count only received/utilized as raised', () => {
  const s = computeStats(data, { now });
  assert.equal(s.totals.raised, 1200);
  assert.equal(s.totals.spent, 250);
  assert.equal(s.totals.unspent, 950);
  assert.equal(s.totals.pending_amount, 50.5);
  assert.equal(s.totals.pending_count, 1);
  assert.equal(s.totals.donations_count, 4);
  assert.equal(s.totals.donors_count, 3);
  assert.equal(s.totals.active_causes, 2);
});

test('zakat / sadaqah / general split', () => {
  const s = computeStats(data, { now });
  assert.deepEqual(s.by_type, [
    { type: 'zakat', amount: 400, count: 1 },
    { type: 'sadaqah', amount: 100, count: 1 },
    { type: 'general', amount: 700, count: 2 },
  ]);
});

test('causes: progress, spent, pending; active furthest-from-goal first', () => {
  const s = computeStats(data, { now });
  assert.deepEqual(s.causes.map((c) => c.title), ['Books', 'Water', 'Old']);
  const water = s.causes.find((c) => c.id === 1);
  assert.equal(water.percent, 60);
  assert.equal(water.spent, 250);
  assert.equal(s.causes.find((c) => c.id === 2).pending_amount, 50.5);
});

test('last 6 months, oldest first, including empty months', () => {
  const s = computeStats(data, { now });
  assert.deepEqual(s.monthly.map((m) => m.month), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.deepEqual(s.monthly.find((m) => m.month === '2026-12'), { month: '2026-12', amount: 500, count: 2 });
  assert.equal(s.monthly.find((m) => m.month === '2026-10').amount, 200);
  assert.equal(s.monthly.find((m) => m.month === '2026-11').amount, 0);
});

test('recurring and empty data', () => {
  assert.deepEqual(computeStats(data, { now }).recurring, { active_count: 2, monthly_amount: 1500 });
  const empty = computeStats({}, { now });
  assert.equal(empty.totals.raised, 0);
  assert.equal(empty.monthly.length, 6);
});
