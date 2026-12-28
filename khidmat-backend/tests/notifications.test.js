// notify() and the event reminders job, with fake repositories (no database).
process.env.SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_KEY ||= 'test-key';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeNotify, sendPush, isExpoToken } = require('../src/services/notify');
const { sendEventReminders, localDate } = require('../src/services/reminders');

const TOKEN = 'ExponentPushToken[abc123]';
const silent = { error: () => {} };

function fakeNotifications(tokens = []) {
  const rows = [];
  return {
    rows,
    removed: [],
    async create(n) {
      const row = { id: rows.length + 1, ...n };
      rows.push(row);
      return row;
    },
    async pushTokensForUser() {
      return tokens;
    },
    async removePushTokens(t) {
      this.removed.push(...t);
    },
    async donorsWithReminder(eventId, donorIds) {
      return new Set(
        rows.filter((r) => r.event_id === eventId && /^Reminder/.test(r.title) && donorIds.includes(r.donorId)).map((r) => r.donorId)
      );
    },
  };
}
const users = { donorIdForUser: async (id) => (id === 99 ? null : id + 100) };

test('notify saves the notification with its related ids', async () => {
  const notifications = fakeNotifications();
  const notify = makeNotify({ users, notifications, fetchImpl: async () => ({ ok: true, json: async () => ({ data: [] }) }) });
  const saved = await notify(1, 'donation_confirmed', 'Donation received', 'Thanks', { donation_id: 5, cause_id: 2 });
  assert.equal(saved.id, 1);
  assert.deepEqual(notifications.rows[0], {
    id: 1,
    donorId: 101,
    title: 'Donation received',
    body: 'Thanks',
    donation_id: 5,
    event_id: null,
    cause_id: 2,
  });
});

test('notify still saves the row when the push fails', async () => {
  const notifications = fakeNotifications([TOKEN]);
  const notify = makeNotify({
    users,
    notifications,
    fetchImpl: async () => {
      throw new Error('network down');
    },
    log: silent,
  });
  const saved = await notify(1, 'event_reminder', 'Reminder', 'Tomorrow', { event_id: 3 });
  assert.ok(saved);
  assert.equal(notifications.rows.length, 1);
});

test('notify skips users without a donor profile (e.g. admins)', async () => {
  const notifications = fakeNotifications();
  const notify = makeNotify({ users, notifications });
  assert.equal(await notify(99, 'x', 't', 'b'), null);
  assert.equal(await notify(null, 'x', 't', 'b'), null);
  assert.equal(notifications.rows.length, 0);
});

test('push goes to Expo with type in data; dead tokens are removed', async () => {
  const notifications = fakeNotifications([TOKEN, 'not-a-token']);
  let sent;
  const notify = makeNotify({
    users,
    notifications,
    fetchImpl: async (url, opts) => {
      sent = { url, body: JSON.parse(opts.body) };
      return { ok: true, json: async () => ({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] }) };
    },
  });
  await notify(1, 'volunteer_confirmed', 'Confirmed', 'See you there', { event_id: 7 });
  assert.equal(sent.url, 'https://exp.host/--/api/v2/push/send');
  assert.equal(sent.body.length, 1); // invalid token never sent
  assert.equal(sent.body[0].to, TOKEN);
  assert.deepEqual(sent.body[0].data, { type: 'volunteer_confirmed', notification_id: 1, event_id: 7 });
  assert.deepEqual(notifications.removed, [TOKEN]);
});

test('sendPush with no valid tokens does not call Expo', async () => {
  let called = false;
  await sendPush(['nope'], { title: 't', body: 'b', data: {} }, async () => {
    called = true;
  });
  assert.equal(called, false);
  assert.equal(isExpoToken('ExpoPushToken[x]'), true);
});

test('event reminders: only confirmed volunteers, and never twice', async () => {
  const now = new Date('2026-12-29T10:00:00Z');
  const today = localDate(0, now);
  const notifications = fakeNotifications();
  const notify = makeNotify({ users: { donorIdForUser: async (uid) => uid - 1000 }, notifications });
  const deps = {
    events: { listBetween: async () => [{ id: 7, title: 'Food Drive', location: 'Karachi', event_date: today }] },
    volunteers: {
      listByEvent: async () => [
        { donor_id: 1, status: 'confirmed' },
        { donor_id: 2, status: 'confirmed' },
        { donor_id: 3, status: 'registered' },
      ],
    },
    notifications,
    users: { userIdsForDonors: async (ids) => Object.fromEntries(ids.map((id) => [id, id + 1000])) },
    notify,
  };

  const first = await sendEventReminders(deps, now);
  assert.equal(first.sent, 2);
  assert.match(notifications.rows[0].title, /^Reminder: Food Drive is today/);
  assert.equal(notifications.rows[0].event_id, 7);

  const second = await sendEventReminders(deps, now);
  assert.equal(second.sent, 0);
  assert.equal(notifications.rows.length, 2);
});

test('reminder dates use Pakistan time', () => {
  // 20:00 UTC on the 29th is already the 30th in Karachi (UTC+5).
  assert.equal(localDate(0, new Date('2026-12-29T20:00:00Z')), '2026-12-30');
  assert.equal(localDate(1, new Date('2026-12-29T20:00:00Z')), '2026-12-31');
});
