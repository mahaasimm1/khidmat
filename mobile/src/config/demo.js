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
    recurring: recurring ? { id: 'demo-recurring', amount, type, interval: 'monthly' } : null,
  };
}
