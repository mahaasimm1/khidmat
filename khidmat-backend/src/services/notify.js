// notify(userId, type, title, body, data = {})
//   1. saves a row in the NGO notifications table for the user's donor profile
//      (skipped if the user has no donor profile, e.g. an admin-only login)
//   2. sends an Expo push to every device the user registered (free, no API key)
// A push failure never breaks the request that called notify(): it is logged.
// type is not stored (the NGO table has no type column); it goes in the push data.
//   donation_pledged, donation_confirmed, fund_utilized  (Person A)
//   volunteer_confirmed, event_reminder                   (Person B)
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

function isExpoToken(token) {
  return /^Expo(nent)?PushToken\[.+\]$/.test(String(token));
}

// Sends one push per token. Returns the tokens Expo says are no longer valid.
async function sendPush(tokens, { title, body, data }, fetchImpl = fetch) {
  const valid = tokens.filter(isExpoToken);
  if (!valid.length) return [];
  const res = await fetchImpl(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(valid.map((to) => ({ to, title, body, data, sound: 'default' }))),
  });
  if (!res.ok) throw new Error(`Expo push failed with status ${res.status}`);
  const json = await res.json().catch(() => ({}));
  const tickets = Array.isArray(json.data) ? json.data : [];
  return valid.filter((_, i) => tickets[i] && tickets[i].details && tickets[i].details.error === 'DeviceNotRegistered');
}

// Built from its dependencies so tests can pass fakes.
function makeNotify({ users, notifications, fetchImpl = (...a) => fetch(...a), log = console }) {
  return async function notify(userId, type, title, body, data = {}) {
    if (!userId) return null;
    const donorId = await users.donorIdForUser(userId);
    if (!donorId) return null;

    const saved = await notifications.create({
      donorId,
      title,
      body,
      donation_id: data.donation_id ?? null,
      event_id: data.event_id ?? null,
      cause_id: data.cause_id ?? null,
    });

    try {
      const tokens = await notifications.pushTokensForUser(userId);
      const dead = await sendPush(tokens, { title, body, data: { type, notification_id: saved.id, ...data } }, fetchImpl);
      if (dead.length) await notifications.removePushTokens(dead);
    } catch (err) {
      log.error('push failed (notification was saved):', err.message || err);
    }
    return saved;
  };
}

// The real notify(), wired to the repositories. Required lazily so tests can
// load makeNotify without a database.
function notify(...args) {
  const users = require('../repositories/users.repository');
  const notifications = require('../repositories/notifications.repository');
  return makeNotify({ users, notifications })(...args);
}

module.exports = { notify, makeNotify, sendPush, isExpoToken };
