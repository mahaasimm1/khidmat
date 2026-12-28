// Notifications on the NGO database + our read state and push tokens.
//   NGO    notifications          donor_id, title, message, related_donation/event/cause_id
//   extras app_notification_reads notification_id, read_at (the NGO table has no read flag)
//   extras app_push_tokens        expo_token, user_id
const { db, extras, unwrap } = require('./_db');

const COLUMNS = 'id, donor_id, title, message, related_donation_id, related_event_id, related_cause_id, created_at';
const LIST_LIMIT = 100;

const isId = (id) => /^\d+$/.test(String(id));

function toApi(row, readAt = null) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    body: row.message,
    donation_id: row.related_donation_id,
    event_id: row.related_event_id,
    cause_id: row.related_cause_id,
    read_at: readAt,
    created_at: row.created_at,
  };
}

async function create({ donorId, title, body, donation_id = null, event_id = null, cause_id = null }) {
  const row = unwrap(
    await db
      .from('notifications')
      .insert([
        {
          donor_id: donorId,
          title,
          message: body,
          related_donation_id: donation_id,
          related_event_id: event_id,
          related_cause_id: cause_id,
        },
      ])
      .select(COLUMNS)
      .single(),
    'Error saving notification'
  );
  return toApi(row);
}

async function readTimes(ids) {
  if (!ids.length) return {};
  const rows = unwrap(
    await extras.from('app_notification_reads').select('notification_id, read_at').in('notification_id', ids),
    'Error fetching read state'
  );
  return Object.fromEntries(rows.map((r) => [r.notification_id, r.read_at]));
}

// Newest first, with read_at, plus how many are unread.
async function listForDonor(donorId) {
  const rows = unwrap(
    await db
      .from('notifications')
      .select(COLUMNS)
      .eq('donor_id', donorId)
      .order('created_at', { ascending: false })
      .limit(LIST_LIMIT),
    'Error fetching notifications'
  );
  const reads = await readTimes(rows.map((r) => r.id));
  const notifications = rows.map((r) => toApi(r, reads[r.id] || null));
  return { notifications, unread_count: notifications.filter((n) => !n.read_at).length };
}

async function findForDonor(id, donorId) {
  if (!isId(id)) return null;
  return unwrap(
    await db.from('notifications').select(COLUMNS).eq('id', id).eq('donor_id', donorId).maybeSingle(),
    'Error fetching notification'
  );
}

// Marks one of the donor's notifications read. null if it isn't theirs.
async function markRead(id, donorId) {
  const row = await findForDonor(id, donorId);
  if (!row) return null;
  const existing = (await readTimes([row.id]))[row.id];
  if (existing) return toApi(row, existing);
  const saved = unwrap(
    await extras
      .from('app_notification_reads')
      .upsert([{ notification_id: row.id }], { onConflict: 'notification_id', ignoreDuplicates: true })
      .select('read_at'),
    'Error saving read state'
  );
  return toApi(row, (saved[0] && saved[0].read_at) || new Date().toISOString());
}

// Marks all of the donor's unread notifications read. Returns how many changed.
async function markAllRead(donorId) {
  const { notifications } = await listForDonor(donorId);
  const unread = notifications.filter((n) => !n.read_at).map((n) => ({ notification_id: n.id }));
  if (!unread.length) return 0;
  unwrap(
    await extras
      .from('app_notification_reads')
      .upsert(unread, { onConflict: 'notification_id', ignoreDuplicates: true })
      .select('notification_id'),
    'Error saving read state'
  );
  return unread.length;
}

// Donor ids (from the list) that already got a "Reminder..." for this event.
async function donorsWithReminder(eventId, donorIds) {
  if (!donorIds.length) return new Set();
  const rows = unwrap(
    await db
      .from('notifications')
      .select('donor_id')
      .eq('related_event_id', eventId)
      .ilike('title', 'Reminder%')
      .in('donor_id', donorIds),
    'Error checking reminders'
  );
  return new Set(rows.map((r) => r.donor_id));
}

// ---------- Push tokens ----------

async function savePushToken(userId, token) {
  unwrap(
    await extras
      .from('app_push_tokens')
      .upsert([{ expo_token: token, user_id: userId, updated_at: new Date().toISOString() }], { onConflict: 'expo_token' })
      .select('expo_token'),
    'Error saving push token'
  );
}

async function pushTokensForUser(userId) {
  const rows = unwrap(
    await extras.from('app_push_tokens').select('expo_token').eq('user_id', userId),
    'Error fetching push tokens'
  );
  return rows.map((r) => r.expo_token);
}

async function removePushTokens(tokens) {
  if (!tokens.length) return;
  unwrap(await extras.from('app_push_tokens').delete().in('expo_token', tokens).select('expo_token'), 'Error removing push tokens');
}

module.exports = {
  create,
  listForDonor,
  markRead,
  markAllRead,
  donorsWithReminder,
  savePushToken,
  pushTokensForUser,
  removePushTokens,
};
