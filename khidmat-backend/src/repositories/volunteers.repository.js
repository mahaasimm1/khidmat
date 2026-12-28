// Volunteers on the NGO database. The NGO has no volunteer role: a volunteer
// is a donor who registers for events.
//   NGO    donors                  name, phone, email, city
//   NGO    volunteer_registrations donor_id, event_id, status, notes (unique per donor+event)
//   extras app_volunteer_profiles  donor_id, skills[], availability
const { db, extras, unwrap, DbError, fullName } = require('./_db');

const SKILLS = ['medical', 'logistics', 'teaching', 'cooking', 'driving', 'fundraising', 'it', 'photography', 'general'];
const REGISTRATION_STATUSES = ['registered', 'confirmed', 'attended', 'cancelled'];

const isId = (id) => /^\d+$/.test(String(id));
const one = (v) => (Array.isArray(v) ? v[0] || null : v || null);

// Thrown when a donor already has a registration for the event.
class AlreadyRegistered extends Error {
  constructor() {
    super('You have already registered for this event');
    this.name = 'AlreadyRegistered';
    this.status = 409;
  }
}

// ---------- Profiles ----------

async function donorsByIds(donorIds) {
  if (!donorIds.length) return [];
  return unwrap(
    await db
      .from('donors')
      .select('id, user_id, first_name, last_name, phone, email, city, users(email)')
      .in('id', donorIds),
    'Error fetching donors'
  );
}

function toProfile(donor, extra) {
  return {
    donor_id: donor.id,
    user_id: donor.user_id,
    name: fullName(donor),
    email: donor.email || (one(donor.users) || {}).email || null,
    phone: donor.phone ?? null,
    city: donor.city ?? null,
    skills: (extra && extra.skills) || [],
    availability: (extra && extra.availability) ?? null,
    has_profile: !!extra,
  };
}

// The volunteer profile of one donor, or null if they never filled one in.
async function getProfile(donorId) {
  const extra = unwrap(
    await extras.from('app_volunteer_profiles').select('donor_id, skills, availability').eq('donor_id', donorId).maybeSingle(),
    'Error fetching volunteer profile'
  );
  if (!extra) return null;
  const [donor] = await donorsByIds([donorId]);
  if (!donor) return null;
  const p = toProfile(donor, extra);
  return { donor_id: p.donor_id, skills: p.skills, availability: p.availability, city: p.city };
}

// skills/availability go to our table; city to the NGO donors row.
async function saveProfile(donorId, { skills, availability, city }) {
  unwrap(
    await extras
      .from('app_volunteer_profiles')
      .upsert([{ donor_id: donorId, skills, availability: availability ?? null, updated_at: new Date().toISOString() }], {
        onConflict: 'donor_id',
      })
      .select('donor_id')
      .single(),
    'Error saving volunteer profile'
  );
  if (city !== undefined) {
    unwrap(await db.from('donors').update({ city: city || null }).eq('id', donorId).select('id'), 'Error saving city');
  }
  return getProfile(donorId);
}

// Every donor with a volunteer profile, with their NGO contact details.
async function listProfiles() {
  const extrasRows = unwrap(
    await extras.from('app_volunteer_profiles').select('donor_id, skills, availability').order('updated_at', { ascending: false }),
    'Error fetching volunteers'
  );
  const donors = await donorsByIds(extrasRows.map((r) => r.donor_id));
  const byId = Object.fromEntries(donors.map((d) => [d.id, d]));
  return extrasRows.filter((r) => byId[r.donor_id]).map((r) => toProfile(byId[r.donor_id], r));
}

// Profiles (or bare donor details, skills = []) for a list of donors.
async function profilesFor(donorIds) {
  if (!donorIds.length) return [];
  const [donors, extrasRows] = await Promise.all([
    donorsByIds(donorIds),
    extras
      .from('app_volunteer_profiles')
      .select('donor_id, skills, availability')
      .in('donor_id', donorIds)
      .then((r) => unwrap(r, 'Error fetching volunteer profiles')),
  ]);
  const extraById = Object.fromEntries(extrasRows.map((r) => [r.donor_id, r]));
  return donors.map((d) => toProfile(d, extraById[d.id]));
}

// ---------- Registrations ----------

const REG_COLUMNS = 'id, donor_id, event_id, status, notes, registered_at';

function toRegistration(row) {
  if (!row) return null;
  return {
    id: row.id,
    event_id: row.event_id,
    donor_id: row.donor_id,
    status: row.status,
    notes: row.notes ?? null,
    registered_at: row.registered_at,
  };
}

async function findRegistration(eventId, donorId) {
  const row = unwrap(
    await db.from('volunteer_registrations').select(REG_COLUMNS).eq('event_id', eventId).eq('donor_id', donorId).maybeSingle(),
    'Error fetching registration'
  );
  return toRegistration(row);
}

async function findRegistrationById(id) {
  if (!isId(id)) return null;
  const row = unwrap(
    await db.from('volunteer_registrations').select(REG_COLUMNS).eq('id', id).maybeSingle(),
    'Error fetching registration'
  );
  return toRegistration(row);
}

// Throws AlreadyRegistered if the donor+event pair exists.
async function createRegistration({ donorId, eventId, status = 'registered', notes = null }) {
  const { data, error } = await db
    .from('volunteer_registrations')
    .insert([{ donor_id: donorId, event_id: eventId, status, notes }])
    .select(REG_COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505') throw new AlreadyRegistered();
    throw new DbError('Error saving registration', error);
  }
  return toRegistration(data);
}

async function setRegistrationStatus(id, status) {
  const row = unwrap(
    await db.from('volunteer_registrations').update({ status }).eq('id', id).select(REG_COLUMNS).maybeSingle(),
    'Error updating registration'
  );
  return toRegistration(row);
}

async function listByEvent(eventId) {
  return unwrap(
    await db.from('volunteer_registrations').select(REG_COLUMNS).eq('event_id', eventId).order('registered_at'),
    'Error fetching registrations'
  ).map(toRegistration);
}

async function listByEvents(eventIds) {
  if (!eventIds.length) return [];
  return unwrap(
    await db.from('volunteer_registrations').select(REG_COLUMNS).in('event_id', eventIds),
    'Error fetching registrations'
  ).map(toRegistration);
}

// A donor's registrations with the event details (newest event first).
async function listAssignments(donorId) {
  const rows = unwrap(
    await db
      .from('volunteer_registrations')
      .select(`${REG_COLUMNS}, events(id, title, location, event_date, status)`)
      .eq('donor_id', donorId),
    'Error fetching assignments'
  );
  return rows
    .map((r) => {
      const ev = one(r.events) || {};
      return {
        registration_id: r.id,
        event_id: r.event_id,
        title: ev.title || null,
        location: ev.location || null,
        event_date: ev.event_date || null,
        event_status: ev.status || null,
        status: r.status,
        notes: r.notes ?? null,
        registered_at: r.registered_at,
      };
    })
    .sort((a, b) => String(b.event_date).localeCompare(String(a.event_date)));
}

// Keeps the NGO's events.attending_volunteers in step with confirmed + attended registrations.
async function refreshAttendingCount(eventId) {
  const { count, error } = await db
    .from('volunteer_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .in('status', ['confirmed', 'attended']);
  if (error) throw new DbError('Error counting volunteers', error);
  unwrap(
    await db.from('events').update({ attending_volunteers: count || 0 }).eq('id', eventId).select('id'),
    'Error updating attending volunteers'
  );
  return count || 0;
}

module.exports = {
  SKILLS,
  REGISTRATION_STATUSES,
  AlreadyRegistered,
  getProfile,
  saveProfile,
  listProfiles,
  profilesFor,
  findRegistration,
  findRegistrationById,
  createRegistration,
  setRegistrationStatus,
  listByEvent,
  listByEvents,
  listAssignments,
  refreshAttendingCount,
};
