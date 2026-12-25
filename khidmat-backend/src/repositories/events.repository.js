// NGO table: events. Owned by Person B after the Day 1 merge (PLAN.md section 3).
// NGO events have no cause link; event_date is a date (no time).
const { db, unwrap } = require('./_db');

const COLUMNS =
  'id, title, description, event_type, location, event_date, attending_volunteers, max_volunteers, image_url, status, created_at';

const EVENT_TYPES = ['charity_drive', 'iftar', 'distribution', 'Fundraising', 'other', 'Community Service'];
const EVENT_STATUSES = ['upcoming', 'ongoing', 'completed', 'cancelled', 'Scheduled'];

const isId = (id) => /^\d+$/.test(String(id));

function toApi(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    cause_id: null,
    event_type: row.event_type,
    location: row.location,
    event_date: row.event_date,
    status: row.status,
    max_volunteers: row.max_volunteers,
    attending_volunteers: row.attending_volunteers,
    image_url: row.image_url,
    created_at: row.created_at,
  };
}

function toDb(f) {
  const out = {};
  for (const k of ['title', 'description', 'location', 'status', 'max_volunteers', 'image_url', 'event_type']) {
    if (f[k] !== undefined) out[k] = f[k];
  }
  // Accept ISO timestamps from old clients; the NGO column is a date.
  if (f.event_date !== undefined) out.event_date = String(f.event_date).slice(0, 10);
  return out;
}

async function list() {
  const rows = unwrap(
    await db.from('events').select(COLUMNS).order('event_date', { ascending: true }),
    'Error fetching events'
  );
  return rows.map(toApi);
}

async function findById(id) {
  if (!isId(id)) return null;
  const row = unwrap(await db.from('events').select(COLUMNS).eq('id', id).maybeSingle(), 'Error fetching event');
  return toApi(row);
}

async function create(fields) {
  const row = unwrap(
    await db
      .from('events')
      .insert([{ event_type: 'other', ...toDb(fields) }])
      .select(COLUMNS)
      .single(),
    'Error creating event'
  );
  return toApi(row);
}

async function update(id, fields) {
  if (!isId(id)) return null;
  const row = unwrap(
    await db
      .from('events')
      .update({ ...toDb(fields), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle(),
    'Error updating event'
  );
  return toApi(row);
}

async function remove(id) {
  if (!isId(id)) return false;
  const row = unwrap(await db.from('events').delete().eq('id', id).select('id').maybeSingle(), 'Error deleting event');
  return !!row;
}

module.exports = { list, findById, create, update, remove, EVENT_TYPES, EVENT_STATUSES };
