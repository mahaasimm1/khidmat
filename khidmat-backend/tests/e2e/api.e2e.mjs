// Full API flow test for the money side. Safe to run many times.
// Run against your TEST project only (never the NGO's live database):
//   1. start the backend:  npm run dev
//   2. API_URL=http://localhost:5000/api ADMIN_EMAIL=admin@test.local ADMIN_PASSWORD=admin123 node tests/e2e/api.e2e.mjs
// It creates its own donors and causes (named "E2E ...") and marks the causes
// "completed" at the end so they don't show up as active in the app.
const B = process.env.API_URL || 'http://localhost:5000/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@test.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const run = Date.now().toString(36);

let pass = 0, fail = 0;
async function call(method, path, body, token) {
  const r = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await r.json(); } catch {}
  return { status: r.status, data };
}
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, JSON.stringify(extra).slice(0, 400)); }
}
const sum = (xs) => Math.round(xs.reduce((s, x) => s + x.amount, 0) * 100) / 100;

// ---------- Accounts ----------
const aliEmail = `ali.${run}@test.local`;
let r = await call('POST', '/auth/signup', { name: 'Ali Raza Khan', email: aliEmail.toUpperCase(), password: 'secret1', phone: '0300', city: 'Karachi', role: 'admin' });
check('signup creates donor via Supabase Auth (admin role ignored)', r.status === 201 && r.data.user.role === 'donor' && r.data.user.donor_id && r.data.user.name === 'Ali Raza Khan', r);
const donor = r.data.token;
r = await call('POST', '/auth/signup', { name: 'X', email: aliEmail, password: 'secret1' });
check('duplicate email (case-insensitive) -> 409', r.status === 409, r);
r = await call('POST', '/auth/login', { email: aliEmail, password: 'secret1' });
check('donor login (Supabase Auth)', r.status === 200 && r.data.user.city === 'Karachi' && !r.data.user.password_hash, r);
r = await call('POST', '/auth/login', { email: aliEmail, password: 'wrong-pass' });
check('wrong password -> 401', r.status === 401, r);
r = await call('POST', '/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
check('admin login', r.status === 200 && r.data.user.role === 'admin', r);
const admin = r.data.token;
r = await call('GET', '/auth/me', null, donor);
check('me', r.status === 200 && r.data.user.email === aliEmail, r);

// ---------- Causes (our own, so results don't depend on old data) ----------
const mk = async (title, extra) => (await call('POST', '/causes', { title: `E2E ${title} ${run}`, target_amount: 100000, ...extra }, admin)).data.cause;
const both = await mk('Water', { donation_type: 'Both', category: 'Healthcare' });
const regular = await mk('Books', { donation_type: 'Regular Donation', category: 'Education' });
const zakatOnly = await mk('Zakat fund', { donation_type: 'Zakat', category: 'Emergency' });
check('create causes with NGO donation types', both && regular && zakatOnly && both.zakat_eligible && both.accepts_general && !regular.zakat_eligible && zakatOnly.accepts_general === false, { both, regular, zakatOnly });
r = await call('POST', '/causes', { title: 'x', target_amount: 5, donation_type: 'zakat-ish' }, admin);
check('unknown cause donation_type -> 400', r.status === 400, r);

r = await call('POST', '/allocation-rules', { name: `E2E urgent ${run}`, cause_id: zakatOnly.id, priority: 3 }, admin);
check('create rule', r.status === 201, r);
const ruleId = r.data.rule && r.data.rule.id;

// ---------- Donating ----------
const causeList = (await call('GET', '/causes', null, donor)).data.causes;
const byId = Object.fromEntries(causeList.map((c) => [c.id, c]));
r = await call('POST', '/donations/preview', { amount: 1000, type: 'zakat' }, donor);
check('zakat "where most needed" only goes to zakat causes', r.status === 200 && r.data.allocations.every((a) => byId[a.cause_id].zakat_eligible) && !r.data.allocations.some((a) => a.cause_id === regular.id) && sum(r.data.allocations) === 1000, r);
r = await call('POST', '/donations/preview', { amount: 1000 }, donor);
check('general "where most needed" skips zakat-only causes', r.status === 200 && !r.data.allocations.some((a) => a.cause_id === zakatOnly.id) && sum(r.data.allocations) === 1000, r);

r = await call('POST', '/donations', { amount: 3000 }, donor);
check('"where most needed" saves one pending donation per cause', r.status === 201 && r.data.donations.length >= 1 && r.data.donations.every((d) => d.status === 'pending' && d.type === 'general') && sum(r.data.donations) === 3000, r);
const splitCount = r.data.donations.length;

r = await call('POST', '/donations', { amount: 5000, cause_id: both.id, type: 'zakat', recurring: true }, donor);
check('zakat + recurring to a "Both" cause', r.status === 201 && r.data.donation.cause_id === both.id && r.data.donation.type === 'zakat' && r.data.recurring && r.data.recurring.type === 'zakat', r);
const waterDonation = r.data.donation, rec = r.data.recurring;
r = await call('POST', '/donations', { amount: 500, cause_id: regular.id, type: 'zakat' }, donor);
check('zakat to "Regular Donation" cause -> 400', r.status === 400, r);
r = await call('POST', '/donations', { amount: 500, cause_id: zakatOnly.id, type: 'sadaqah' }, donor);
check('sadaqah to "Zakat"-only cause -> 400', r.status === 400, r);
r = await call('POST', '/donations', { amount: 500, cause_id: 99999999 }, donor);
check('unknown cause -> 404', r.status === 404, r);
r = await call('POST', '/donations', { amount: 500, cause_id: regular.id }, admin);
check('admin without donor profile cannot donate -> 403', r.status === 403, r);

r = await call('GET', '/donations/me', null, donor);
check('my donations with cause titles', r.status === 200 && r.data.donations.length === splitCount + 1 && r.data.donations.every((d) => d.cause_title), r);
r = await call('GET', '/donations', null, admin);
check('admin list shows donor name', r.status === 200 && r.data.donations.some((d) => d.donor_name === 'Ali Raza Khan'), r);

// ---------- Received -> expenses -> tracking ----------
r = await call('PATCH', `/donations/${waterDonation.id}/status`, { status: 'received' }, donor);
check('donor cannot confirm -> 403', r.status === 403, r);
r = await call('PATCH', `/donations/${waterDonation.id}/status`, { status: 'received' }, admin);
check('admin confirms received', r.status === 200 && r.data.donation.status === 'received', r);
r = await call('PATCH', `/donations/${waterDonation.id}/status`, { status: 'received' }, admin);
check('confirm twice -> 409', r.status === 409, r);
r = await call('GET', `/causes/${both.id}`, null, donor);
check('raised amount went up by 5000', r.data.cause.raised_amount === both.raised_amount + 5000, r);

r = await call('POST', `/causes/${both.id}/expenses`, { vendor_name: 'Pump Co', purpose: 'Hand pump in Mithi', amount: 2000, payment_date: '2026-12-24', ntn_number: '1234567' }, admin);
check('expense uses the received donation', r.status === 201 && r.data.donations_used === 1 && r.data.unassigned_amount === 0 && r.data.donations_fully_utilized === 0, r);
r = await call('GET', `/donations/${waterDonation.id}/tracking`, null, donor);
check('tracking shows the utilization', r.status === 200 && r.data.summary.utilized === 2000 && r.data.summary.remaining === 3000 && r.data.utilizations[0].vendor_name === 'Pump Co' && r.data.steps[1].done, r);
r = await call('POST', `/causes/${both.id}/expenses`, { vendor_name: 'Pipe Co', purpose: 'Pipes', amount: 4000 }, admin);
check('second expense uses the rest; extra is unassigned', r.status === 201 && r.data.donations_fully_utilized === 1 && r.data.unassigned_amount === 1000, r);
r = await call('GET', `/donations/${waterDonation.id}/tracking`, null, donor);
check('donation is now utilized', r.data.donation.status === 'utilized' && r.data.summary.percent_utilized === 100, r);
r = await call('GET', `/causes/${both.id}/expenses`, null, donor);
check('list expenses', r.status === 200 && r.data.expenses.length === 2 && r.data.total_spent === 6000, r);

const other = (await call('POST', '/auth/signup', { name: 'Sara', email: `sara.${run}@test.local`, password: 'secret1' })).data.token;
r = await call('GET', `/donations/${waterDonation.id}/tracking`, null, other);
check('another donor cannot track it -> 403', r.status === 403, r);

// ---------- Recurring ----------
r = await call('GET', '/donations/recurring/me', null, donor);
check('my recurring', r.status === 200 && r.data.recurring.length === 1 && r.data.recurring[0].id === rec.id, r);
r = await call('DELETE', `/donations/recurring/${rec.id}`, null, other);
check("can't cancel someone else's recurring -> 404", r.status === 404, r);
r = await call('DELETE', `/donations/recurring/${rec.id}`, null, donor);
check('cancel recurring', r.status === 200, r);

// ---------- Tidy up ----------
for (const c of [both, regular, zakatOnly]) await call('PUT', `/causes/${c.id}`, { status: 'completed' }, admin);
if (ruleId) await call('DELETE', `/allocation-rules/${ruleId}`, null, admin);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
