// Roles and the volunteer routes through the real Express app. The database
// calls these routes make are replaced with fakes, so no database is needed.
process.env.SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_KEY ||= 'test-key';
process.env.JWT_SECRET = 'test-secret';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const users = require('../src/repositories/users.repository');
const events = require('../src/repositories/events.repository');
const volunteers = require('../src/repositories/volunteers.repository');
const app = require('../src/app');

const donorToken = jwt.sign({ id: 1, role: 'donor' }, process.env.JWT_SECRET);
const adminToken = jwt.sign({ id: 2, role: 'admin' }, process.env.JWT_SECRET);

let server, base;
before(async () => {
  // Fakes: user 1 is donor 11; event 5 exists; donor 11 is already registered for it.
  users.donorIdForUser = async (id) => (id === 1 ? 11 : null);
  events.findById = async (id) => (String(id) === '5' ? { id: 5, title: 'Drive', status: 'upcoming', requirements: [] } : null);
  const regs = new Map(); // "donor:event" -> registration
  volunteers.findRegistration = async (eventId, donorId) => regs.get(`${donorId}:${eventId}`) || null;
  volunteers.createRegistration = async ({ donorId, eventId }) => {
    const key = `${donorId}:${eventId}`;
    if (regs.has(key)) throw new volunteers.AlreadyRegistered();
    const r = { id: regs.size + 1, event_id: eventId, donor_id: donorId, status: 'registered' };
    regs.set(key, r);
    return r;
  };
  volunteers.setRegistrationStatus = async (id, status) => {
    const r = [...regs.values()].find((x) => x.id === id);
    r.status = status;
    return r;
  };

  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = (method, path, token, body) =>
  fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

test('no token -> 401', async () => {
  assert.equal((await call('GET', '/notifications')).status, 401);
  assert.equal((await call('GET', '/volunteers/me')).status, 401);
});

test('donor gets 403 on every admin route', async () => {
  const adminRoutes = [
    ['GET', '/volunteers'],
    ['GET', '/events/5/matches'],
    ['GET', '/events/5/registrations'],
    ['POST', '/events/5/assign', { donor_id: 11 }],
    ['PUT', '/events/5/requirements', { requirements: [] }],
    ['PATCH', '/events/5/registrations/1', { status: 'attended' }],
    ['POST', '/jobs/event-reminders'],
    ['POST', '/jobs/run-recurring'],
    ['POST', '/events', { title: 'x', event_date: '2027-01-01' }],
    ['GET', '/stats'],
  ];
  for (const [method, path, body] of adminRoutes) {
    const r = await call(method, path, donorToken, body);
    assert.equal(r.status, 403, `${method} ${path} should be 403 for a donor`);
  }
});

test('admin passes the role check (validation runs next)', async () => {
  const r = await call('PUT', '/events/5/requirements', adminToken, { requirements: [{ skill: 'juggling' }] });
  assert.equal(r.status, 400);
});

test('apply once -> 201, apply again -> 409', async () => {
  const first = await call('POST', '/events/5/apply', donorToken, {});
  assert.equal(first.status, 201);
  assert.equal((await first.json()).registration.status, 'registered');
  const again = await call('POST', '/events/5/apply', donorToken, {});
  assert.equal(again.status, 409);
});

test('withdraw, then apply again -> registered again', async () => {
  volunteers.refreshAttendingCount = async () => 0;
  const w = await call('DELETE', '/events/5/apply', donorToken);
  assert.equal(w.status, 200);
  assert.equal((await w.json()).registration.status, 'cancelled');
  const r = await call('POST', '/events/5/apply', donorToken, {});
  assert.equal(r.status, 201);
  assert.equal((await r.json()).registration.status, 'registered');
});

test('apply to a missing event -> 404; a login without donor profile -> 403', async () => {
  assert.equal((await call('POST', '/events/999/apply', donorToken, {})).status, 404);
  assert.equal((await call('POST', '/events/5/apply', adminToken, {})).status, 403);
});

test('invalid push token -> 400', async () => {
  assert.equal((await call('POST', '/notifications/push-token', donorToken, { token: 'abc' })).status, 400);
});
