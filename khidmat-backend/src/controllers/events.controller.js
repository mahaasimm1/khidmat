// Owned by Person B after the Day 1 merge (see PLAN.md section 3).
const events = require('../repositories/events.repository');
const { serverError } = require('./_errors');

// ---------- LIST ALL EVENTS ----------
async function getEvents(req, res) {
  try {
    return res.status(200).json({ events: await events.list() });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- GET SINGLE EVENT ----------
async function getEventById(req, res) {
  try {
    const event = await events.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.status(200).json({ event });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- CREATE EVENT (admin only) ----------
// Body: { title, event_date: "YYYY-MM-DD", description?, location?, event_type?, max_volunteers?, image_url? }
async function createEvent(req, res) {
  try {
    const { title, event_date, event_type } = req.body || {};

    if (!title || !event_date) {
      return res.status(400).json({ error: 'title and event_date are required' });
    }
    if (event_type !== undefined && !events.EVENT_TYPES.includes(event_type)) {
      return res.status(400).json({ error: `event_type must be one of: ${events.EVENT_TYPES.join(', ')}` });
    }

    const event = await events.create(req.body);
    return res.status(201).json({ event });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- UPDATE EVENT (admin only) ----------
async function updateEvent(req, res) {
  try {
    const body = req.body || {};
    if (body.event_type !== undefined && !events.EVENT_TYPES.includes(body.event_type)) {
      return res.status(400).json({ error: `event_type must be one of: ${events.EVENT_TYPES.join(', ')}` });
    }
    if (body.status !== undefined && !events.EVENT_STATUSES.includes(body.status)) {
      return res.status(400).json({ error: `status must be one of: ${events.EVENT_STATUSES.join(', ')}` });
    }

    const event = await events.update(req.params.id, body);
    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.status(200).json({ event });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- DELETE EVENT (admin only) ----------
async function deleteEvent(req, res) {
  try {
    if (!(await events.remove(req.params.id))) {
      return res.status(404).json({ error: 'Event not found' });
    }
    return res.status(200).json({ message: 'Event deleted' });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = { getEvents, getEventById, createEvent, updateEvent, deleteEvent };
