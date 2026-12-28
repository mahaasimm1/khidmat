// Volunteers (Person B). A volunteer is an NGO donor with a skills profile who
// registers for events. Apply = registration "registered"; admin assign = "confirmed".
const users = require('../repositories/users.repository');
const events = require('../repositories/events.repository');
const volunteers = require('../repositories/volunteers.repository');
const { rankMatches, slotStatus, isOverCapacity } = require('../services/matching');
const { notify } = require('../services/notify');
const { serverError } = require('./_errors');

const { SKILLS } = volunteers;

// ---------- Input checks (exported for tests) ----------

function parseProfile(body) {
  const { skills, availability, city } = body || {};
  if (!Array.isArray(skills)) return { error: 'skills must be a list' };
  const clean = [...new Set(skills.map((s) => String(s).trim().toLowerCase()))];
  const unknown = clean.filter((s) => !SKILLS.includes(s));
  if (unknown.length) return { error: `unknown skill(s): ${unknown.join(', ')}. Allowed: ${SKILLS.join(', ')}` };
  if (availability !== undefined && availability !== null && typeof availability !== 'string') {
    return { error: 'availability must be text' };
  }
  if (city !== undefined && city !== null && typeof city !== 'string') return { error: 'city must be text' };
  return {
    profile: {
      skills: clean,
      availability: availability ? availability.trim().slice(0, 200) : null,
      city: city === undefined ? undefined : (city || '').trim() || null,
    },
  };
}

function parseRequirements(body) {
  const list = body && body.requirements;
  if (!Array.isArray(list)) return { error: 'requirements must be a list of { skill, slots }' };
  const seen = new Set();
  const out = [];
  for (const r of list) {
    const skill = String((r && r.skill) || '').trim().toLowerCase();
    const slots = r && r.slots === undefined ? 1 : Number(r && r.slots);
    if (!SKILLS.includes(skill)) return { error: `unknown skill "${skill}". Allowed: ${SKILLS.join(', ')}` };
    if (!Number.isInteger(slots) || slots < 1) return { error: 'slots must be a whole number of at least 1' };
    if (seen.has(skill)) return { error: `skill "${skill}" is listed twice` };
    seen.add(skill);
    out.push({ skill, slots });
  }
  return { requirements: out };
}

async function donorOr403(req, res) {
  const donorId = await users.donorIdForUser(req.user.id);
  if (!donorId) {
    res.status(403).json({ error: 'Only donor accounts can volunteer' });
    return null;
  }
  return donorId;
}

// ---------- Volunteer (logged-in donor) ----------

// GET /volunteers/me
async function getMyProfile(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    return res.status(200).json({ profile: donorId ? await volunteers.getProfile(donorId) : null, skills: SKILLS });
  } catch (err) {
    return serverError(res, err);
  }
}

// PUT /volunteers/me  { skills[], availability?, city? }
async function updateMyProfile(req, res) {
  const { profile, error } = parseProfile(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const donorId = await donorOr403(req, res);
    if (!donorId) return;
    return res.status(200).json({ profile: await volunteers.saveProfile(donorId, profile) });
  } catch (err) {
    return serverError(res, err);
  }
}

// GET /volunteers/me/assignments
async function getMyAssignments(req, res) {
  try {
    const donorId = await users.donorIdForUser(req.user.id);
    return res.status(200).json({ assignments: donorId ? await volunteers.listAssignments(donorId) : [] });
  } catch (err) {
    return serverError(res, err);
  }
}

// POST /events/:id/apply  { notes? }
async function applyToEvent(req, res) {
  try {
    const donorId = await donorOr403(req, res);
    if (!donorId) return;
    const event = await events.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (['cancelled', 'completed'].includes(event.status)) {
      return res.status(400).json({ error: `This event is ${event.status}` });
    }
    const notes = req.body && req.body.notes ? String(req.body.notes).slice(0, 500) : null;
    // Someone who withdrew can apply again (the NGO allows one row per donor+event).
    const existing = await volunteers.findRegistration(event.id, donorId);
    if (existing && existing.status !== 'cancelled') {
      return res.status(409).json({ error: 'You have already registered for this event' });
    }
    const registration = existing
      ? await volunteers.setRegistrationStatus(existing.id, 'registered')
      : await volunteers.createRegistration({ donorId, eventId: event.id, notes });
    return res.status(201).json({ registration });
  } catch (err) {
    if (err.name === 'AlreadyRegistered') return res.status(409).json({ error: err.message });
    return serverError(res, err);
  }
}

// DELETE /events/:id/apply  (volunteer withdraws: status cancelled)
async function withdrawFromEvent(req, res) {
  try {
    const donorId = await donorOr403(req, res);
    if (!donorId) return;
    const reg = await volunteers.findRegistration(req.params.id, donorId);
    if (!reg || reg.status === 'cancelled') return res.status(404).json({ error: 'You are not registered for this event' });
    const registration = await volunteers.setRegistrationStatus(reg.id, 'cancelled');
    if (reg.status === 'confirmed') await volunteers.refreshAttendingCount(reg.event_id);
    return res.status(200).json({ registration });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- Admin ----------

// GET /volunteers
async function listVolunteers(req, res) {
  try {
    return res.status(200).json({ volunteers: await volunteers.listProfiles(), skills: SKILLS });
  } catch (err) {
    return serverError(res, err);
  }
}

// Everything matching and the admin page need for one event.
async function loadEventPeople(event) {
  const [registrations, pool] = await Promise.all([volunteers.listByEvent(event.id), volunteers.listProfiles()]);
  // People who applied without filling in a profile still show up (skills = []).
  const known = new Set(pool.map((p) => p.donor_id));
  const extra = await volunteers.profilesFor(registrations.map((r) => r.donor_id).filter((id) => !known.has(id)));
  const people = [...pool, ...extra];
  const byDonor = Object.fromEntries(people.map((p) => [p.donor_id, p]));
  const confirmed = registrations
    .filter((r) => ['confirmed', 'attended'].includes(r.status))
    .map((r) => byDonor[r.donor_id] || { donor_id: r.donor_id, skills: [] });
  return { registrations, people, byDonor, confirmed };
}

// GET /events/:id/matches
async function getMatches(req, res) {
  try {
    const event = await events.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const { registrations, people, confirmed } = await loadEventPeople(event);
    return res.status(200).json({
      matches: rankMatches({ event, volunteers: people, registrations }),
      requirements: slotStatus(event.requirements, confirmed),
      confirmed_count: confirmed.length,
      max_volunteers: event.max_volunteers ?? null,
    });
  } catch (err) {
    return serverError(res, err);
  }
}

// GET /events/:id/registrations
async function getRegistrations(req, res) {
  try {
    const event = await events.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const { registrations, byDonor } = await loadEventPeople(event);
    return res.status(200).json({
      registrations: registrations.map((r) => {
        const p = byDonor[r.donor_id] || {};
        return { ...r, name: p.name || null, email: p.email || null, phone: p.phone || null, skills: p.skills || [] };
      }),
    });
  } catch (err) {
    return serverError(res, err);
  }
}

// POST /events/:id/assign  { donor_id }
async function assignVolunteer(req, res) {
  const donorId = Number(req.body && req.body.donor_id);
  if (!Number.isInteger(donorId) || donorId < 1) return res.status(400).json({ error: 'donor_id is required' });
  try {
    const event = await events.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    const { byDonor, confirmed } = await loadEventPeople(event);
    const person = byDonor[donorId] || (await volunteers.profilesFor([donorId]))[0];
    if (!person) return res.status(404).json({ error: 'Volunteer not found' });

    const existing = await volunteers.findRegistration(event.id, donorId);
    if (existing && ['confirmed', 'attended'].includes(existing.status)) {
      return res.status(409).json({ error: 'This volunteer is already confirmed for the event' });
    }
    const over_capacity = isOverCapacity({ event, volunteerSkills: person.skills, confirmed });

    const registration = existing
      ? await volunteers.setRegistrationStatus(existing.id, 'confirmed')
      : await volunteers.createRegistration({ donorId, eventId: event.id, status: 'confirmed', notes: 'Assigned by admin' });
    await volunteers.refreshAttendingCount(event.id);

    try {
      await notify(
        person.user_id,
        'volunteer_confirmed',
        `You're confirmed for ${event.title}`,
        `You have been assigned as a volunteer for ${event.title} on ${event.event_date}${event.location ? ` at ${event.location}` : ''}.`,
        { event_id: event.id }
      );
    } catch (err) {
      console.error('notify failed (the assignment was saved):', err);
    }

    return res.status(200).json({ registration, over_capacity });
  } catch (err) {
    return serverError(res, err);
  }
}

// PATCH /events/:id/registrations/:regId  { status: attended | cancelled | registered | confirmed }
async function updateRegistration(req, res) {
  const status = req.body && req.body.status;
  if (!volunteers.REGISTRATION_STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${volunteers.REGISTRATION_STATUSES.join(', ')}` });
  }
  try {
    const reg = await volunteers.findRegistrationById(req.params.regId);
    if (!reg || String(reg.event_id) !== String(req.params.id)) {
      return res.status(404).json({ error: 'Registration not found' });
    }
    const registration = await volunteers.setRegistrationStatus(reg.id, status);
    await volunteers.refreshAttendingCount(reg.event_id);
    return res.status(200).json({ registration });
  } catch (err) {
    return serverError(res, err);
  }
}

// PUT /events/:id/requirements  { requirements: [{ skill, slots }] }
async function setRequirements(req, res) {
  const { requirements, error } = parseRequirements(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const event = await events.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    return res.status(200).json({ requirements: await events.setRequirements(event.id, requirements) });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = {
  parseProfile,
  parseRequirements,
  getMyProfile,
  updateMyProfile,
  getMyAssignments,
  applyToEvent,
  withdrawFromEvent,
  listVolunteers,
  getMatches,
  getRegistrations,
  assignVolunteer,
  updateRegistration,
  setRequirements,
};
