export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

export const DEMO_USER = {
  id: 'demo-user-001',
  name: 'Demo Donor',
  email: 'demo@khidmat.local',
  role: 'donor',
  phone: '03000000000',
};

export const DEMO_CAUSES = [
  {
    id: 'demo-cause-water',
    title: 'Clean Water for Thar',
    description: 'Help provide reliable clean water access for communities in Tharparkar.',
    category: 'health',
    target_amount: 500000,
    raised_amount: 180000,
    zakat_eligible: true,
    accepts_general: true,
    donation_type: 'Both',
    status: 'active',
    created_at: '2026-09-01T00:00:00Z',
  },
  {
    id: 'demo-cause-food',
    title: 'Ramadan Food Packages',
    description: 'Provide essential food packages to families facing food insecurity.',
    category: 'food',
    target_amount: 300000,
    raised_amount: 95000,
    zakat_eligible: false,
    accepts_general: true,
    donation_type: 'Regular Donation',
    status: 'active',
    created_at: '2026-09-02T00:00:00Z',
  },
];

let demoDonations = [
  {
    id: 'demo-donation-001',
    cause_id: 'demo-cause-water',
    cause_title: 'Clean Water for Thar',
    amount: 2500,
    type: 'general',
    status: 'received',
    created_at: '2026-09-20T12:00:00Z',
  },
];

export function getDemoCause(id) {
  return DEMO_CAUSES.find((cause) => cause.id === id) || null;
}

export function getDemoDonations() {
  return { donations: demoDonations };
}

// Demo version of the backend's split: by amount still needed.
export function previewDemoDonation({ cause_id, amount, type }) {
  if (cause_id) {
    const cause = getDemoCause(cause_id);
    return { allocations: [{ cause_id, cause_title: cause?.title || 'Cause', amount }] };
  }
  const eligible = DEMO_CAUSES.filter((c) => (type === 'zakat' ? c.zakat_eligible : c.accepts_general !== false));
  const needs = eligible.map((c) => Math.max(c.target_amount - c.raised_amount, 1));
  const total = needs.reduce((s, n) => s + n, 0);
  let left = amount;
  const allocations = eligible.map((c, i) => {
    const share = i === eligible.length - 1 ? left : Math.round((amount * needs[i]) / total);
    left -= share;
    return { cause_id: c.id, cause_title: c.title, amount: share };
  });
  return { allocations };
}

export function addDemoDonation({ cause_id, amount, type, recurring }) {
  const { allocations } = previewDemoDonation({ cause_id, amount, type });
  const donations = allocations.map((a, i) => ({
    id: `demo-donation-${Date.now()}-${i}`,
    cause_id: a.cause_id,
    cause_title: a.cause_title,
    amount: a.amount,
    type: type || 'general',
    status: 'pending',
    created_at: new Date().toISOString(),
  }));
  demoDonations = [...donations, ...demoDonations];
  return {
    donation: donations[0],
    donations,
    allocations,
    recurring: recurring ? addDemoRecurring({ cause_id, amount, type }) : null,
  };
}

let demoRecurring = [];
function addDemoRecurring({ cause_id, amount, type }) {
  const next = new Date();
  next.setMonth(next.getMonth() + 1);
  const r = {
    id: `demo-recurring-${Date.now()}`,
    cause_id: cause_id || null,
    cause_title: cause_id ? getDemoCause(cause_id)?.title || 'Cause' : 'Where most needed',
    amount,
    type: type || 'general',
    interval: 'monthly',
    next_charge_date: next.toISOString().slice(0, 10),
    active: true,
  };
  demoRecurring = [r, ...demoRecurring];
  return r;
}
export function getDemoRecurring() {
  return demoRecurring;
}
export function cancelDemoRecurring(id) {
  demoRecurring = demoRecurring.map((r) => (r.id === id ? { ...r, active: false } : r));
  return { message: 'Recurring donation cancelled' };
}

export function getDemoTracking(id) {
  const donation = demoDonations.find((d) => d.id === id) || demoDonations[0];
  const utilized = donation.status === 'pending' ? 0 : Math.round(donation.amount * 0.6);
  return {
    donation,
    utilizations: utilized
      ? [{ id: 'u1', amount: utilized, date: '2026-12-20', vendor_name: 'Local supplier', purpose: 'Supplies for the cause', description: 'Demo utilization' }]
      : [],
    summary: { amount: donation.amount, utilized, remaining: donation.amount - utilized, percent_utilized: Math.round((utilized / donation.amount) * 100) },
    steps: [
      { status: 'pending', label: 'Donation recorded', done: true, at: donation.created_at },
      { status: 'received', label: 'Received by the NGO', done: donation.status !== 'pending' },
      { status: 'utilized', label: 'Fully spent on the cause', done: donation.status === 'utilized' },
    ],
  };
}
