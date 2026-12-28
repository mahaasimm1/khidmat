// In-app notifications (NGO notifications table, read state in our extras DB)
// and Expo push token registration.
const users = require('../repositories/users.repository');
const notifications = require('../repositories/notifications.repository');
const { isExpoToken } = require('../services/notify');
const { serverError } = require('./_errors');

// GET /notifications
async function listMine(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    if (!donorId) return res.status(200).json({ notifications: [], unread_count: 0 });
    return res.status(200).json(await notifications.listForDonor(donorId));
  } catch (err) {
    return serverError(res, err);
  }
}

// PATCH /notifications/:id/read
async function markRead(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    const notification = donorId ? await notifications.markRead(req.params.id, donorId) : null;
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    return res.status(200).json({ notification });
  } catch (err) {
    return serverError(res, err);
  }
}

// PATCH /notifications/read-all
async function markAllRead(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    return res.status(200).json({ updated: donorId ? await notifications.markAllRead(donorId) : 0 });
  } catch (err) {
    return serverError(res, err);
  }
}

// POST /notifications/push-token  { token: "ExponentPushToken[...]" }
async function savePushToken(req, res) {
  const token = req.body && req.body.token;
  if (!token || !isExpoToken(token)) return res.status(400).json({ error: 'token must be an Expo push token' });
  try {
    await notifications.savePushToken(req.user.id, token);
    return res.status(200).json({ ok: true });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = { listMine, markRead, markAllRead, savePushToken };
