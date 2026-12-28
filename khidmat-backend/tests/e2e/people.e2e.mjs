// Full API flow test for the people side (volunteers + notifications). Safe to run many times.
// Run against your TEST project only (never the NGO's live database):
//   1. start the backend:  npm run dev
//   2. API_URL=http://localhost:5000/api ADMIN_EMAIL=admin@test.local ADMIN_PASSWORD=admin123 node tests/e2e/people.e2e.mjs
// It creates its own donor and an "E2E" event for tomorrow, and marks the
// event "completed" at the end so it doesn't show in the app.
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
// Tomorrow in Pakistan time (the reminders job uses Asia/Karachi).
const pkToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const t = new Date(`${pkToday}T12:00:00Z`);
t.setUTCDate(t.getUTCDate() + 1);
const tomorrow = t.toISOString().slice(0, 10);

// ---------- Accounts ----------
let r = await call('POST', '/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
check('admin login', r.status === 200 && r.data.user.role === 'admin', r);
const admin = r.data.token;
r = await call('POST', '/auth/signup', { name: 'Hina E2E Volunteer', email: `hina.${run}@test.local`, password: 'secret1', city: 'Karachi' });
check('volunteer signs up (as a donor)', r.status === 201, r);
const vol = r.data.token;
r = await call('POST', '/auth/signup', { name: 'Kamran E2E Other', email: `kamran.${run}@test.local`, password: 'secret1', city: 'Lahore' });
const other = r.data.token;

// ---------- Roles ----------
r = await call('GET', '/volunteers', null, vol);
check('donor -> 403 on GET /volunteers', r.status === 403, r);
r = await call('POST', '/jobs/event-reminders', null, vol);
check('donor -> 403 on reminders job', r.status === 403, r);

// ---------- Profile ----------
r = await call('GET', '/volunteers/me', null, vol);
check('no profile yet', r.status === 200 && r.data.profile === null, r);
r = await call('PUT', '/volunteers/me', { skills: ['juggling'] }, vol);
check('unknown skill -> 400', r.status === 400, r);
r = await call('PUT', '/volunteers/me', { skills: ['Medical', 'logistics'], availability: 'Weekends', city: 'Karachi' }, vol);
check('save profile', r.status === 200 && r.data.profile.skills.join() === 'medical,logistics' && r.data.profile.city === 'Karachi', r);
await call('PUT', '/volunteers/me', { skills: ['cooking'], city: 'Lahore' }, other);

// ---------- Event + requirements ----------
r = await call('POST', '/events', { title: `E2E Camp ${run}`, event_date: tomorrow, location: 'Saddar, Karachi', max_volunteers: 2, event_type: 'other' }, admin);
check('admin creates event', r.status === 201, r);
const ev = r.data.event;
r = await call('PUT', `/events/${ev.id}/requirements`, { requirements: [{ skill: 'medical', slots: 1 }, { skill: 'cooking', slots: 1 }] }, admin);
check('set requirements', r.status === 200 && r.data.requirements.length === 2, r);
r = await call('GET', `/events/${ev.id}`, null, vol);
check('event shows requirements', r.data.event.requirements.length === 2, r);

// ---------- Apply ----------
r = await call('POST', `/events/${ev.id}/apply`, { notes: 'After 2pm' }, vol);
check('apply -> 201 registered', r.status === 201 && r.data.registration.status === 'registered', r);
r = await call('POST', `/events/${ev.id}/apply`, {}, vol);
check('apply twice -> 409', r.status === 409, r);
r = await call('GET', '/volunteers/me/assignments', null, vol);
check('my assignments lists it', r.data.assignments.some((a) => a.event_id === ev.id && a.status === 'registered'), r);

// ---------- Matches ----------
r = await call('GET', `/events/${ev.id}/matches`, null, admin);
const me = (r.data.matches || []).find((m) => m.name === 'Hina E2E Volunteer');
const kam = (r.data.matches || []).find((m) => m.name === 'Kamran E2E Other');
check('match score: medical(10) + Karachi(3) + applied(2) = 15', me && me.score === 15 && me.matched_skills.join() === 'medical', me);
check('other volunteer: cooking(10) only', kam && kam.score === 10, kam);
const rank = (x) => r.data.matches.findIndex((m) => x && m.donor_id === x.donor_id);
check('ranked highest first', me && kam && rank(me) < rank(kam), r.data.matches.slice(0, 3));

// ---------- Assign + notification ----------
r = await call('POST', `/events/${ev.id}/assign`, { donor_id: me.donor_id }, admin);
check('assign -> confirmed', r.status === 200 && r.data.registration.status === 'confirmed' && r.data.over_capacity === false, r);
r = await call('POST', `/events/${ev.id}/assign`, { donor_id: me.donor_id }, admin);
check('assign again -> 409', r.status === 409, r);
r = await call('GET', `/events/${ev.id}/matches`, null, admin);
check('confirmed volunteer left out of matches', !r.data.matches.some((m) => m.donor_id === me.donor_id), r);
check('medical slot now full', r.data.requirements.find((x) => x.skill === 'medical').full === true, r.data.requirements);
r = await call('GET', `/events/${ev.id}`, null, admin);
check('attending_volunteers updated', r.data.event.attending_volunteers === 1, r.data.event);

r = await call('GET', '/notifications', null, vol);
const conf = (r.data.notifications || []).find((n) => n.event_id === ev.id);
check('volunteer got "confirmed" notification, unread', conf && !conf.read_at && r.data.unread_count >= 1, r);

// ---------- Reminders (event is tomorrow) ----------
r = await call('POST', '/jobs/event-reminders', null, admin);
const mine = (r.data.events || []).find((e) => e.event_id === ev.id);
check('reminders: 1 sent for our event', r.status === 200 && mine && mine.sent === 1, r);
r = await call('POST', '/jobs/event-reminders', null, admin);
const again = (r.data.events || []).find((e) => e.event_id === ev.id);
check('reminders again: 0 sent (no duplicates)', again && again.sent === 0, r);

// ---------- Read state ----------
r = await call('GET', '/notifications', null, vol);
const reminders = r.data.notifications.filter((n) => n.event_id === ev.id && n.title.startsWith('Reminder'));
check('exactly one reminder', reminders.length === 1, r.data.notifications);
r = await call('PATCH', `/notifications/${conf.id}/read`, null, other);
check("can't mark someone else's notification -> 404", r.status === 404, r);
r = await call('PATCH', `/notifications/${conf.id}/read`, null, vol);
check('mark one read', r.status === 200 && r.data.notification.read_at, r);
r = await call('PATCH', '/notifications/read-all', null, vol);
check('read all', r.status === 200 && r.data.updated >= 1, r);
r = await call('GET', '/notifications', null, vol);
check('unread_count 0', r.data.unread_count === 0, r.data);
r = await call('POST', '/notifications/push-token', { token: 'ExponentPushToken[e2e-fake]' }, vol);
check('save push token', r.status === 200 && r.data.ok, r);

// ---------- Registrations / attended ----------
r = await call('GET', `/events/${ev.id}/registrations`, null, admin);
const reg = r.data.registrations.find((x) => x.donor_id === me.donor_id);
check('admin sees registration with skills', reg && reg.skills.includes('medical') && reg.notes === 'After 2pm', r);
r = await call('PATCH', `/events/${ev.id}/registrations/${reg.id}`, { status: 'attended' }, admin);
check('mark attended', r.status === 200 && r.data.registration.status === 'attended', r);

// ---------- Withdraw + re-apply (other volunteer) ----------
await call('POST', `/events/${ev.id}/apply`, {}, other);
r = await call('DELETE', `/events/${ev.id}/apply`, null, other);
check('withdraw -> cancelled', r.status === 200 && r.data.registration.status === 'cancelled', r);
r = await call('POST', `/events/${ev.id}/apply`, {}, other);
check('apply again after withdrawing -> registered', r.status === 201 && r.data.registration.status === 'registered', r);

// ---------- Clean up ----------
await call('PUT', `/events/${ev.id}`, { status: 'completed' }, admin);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
