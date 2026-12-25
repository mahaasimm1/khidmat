// NGO table: causes. API keeps our names (target_amount, zakat_eligible);
// the NGO stores goal_amount and a free-text donation_type.
const { db, unwrap, num } = require('./_db');

const COLUMNS =
  'id, title, description, category, goal_amount, raised_amount, donation_type, status, image_url, video_url, created_at';

// ---- The ONE place that reads the NGO's causes.donation_type ----
// Website values (checked on the NGO DB, 2026-12-25): "Both", "Regular Donation"
// (and presumably "Zakat" for zakat-only causes).
//   Both             -> accepts zakat AND general/sadaqah
//   Regular Donation -> general/sadaqah only
//   Zakat            -> zakat only
const CAUSE_DONATION_TYPES = ['Both', 'Regular Donation', 'Zakat'];

function isZakatEligible(donationType) {
  return /zakat|both/i.test(donationType || '');
}
function acceptsGeneral(donationType) {
  return !/^\s*zakat\s*$/i.test(donationType || '');
}
// API -> NGO value. An explicit donation_type wins; otherwise zakat_eligible
// true = "Both", false = "Regular Donation".
function donationTypeFor({ donation_type, zakat_eligible }) {
  if (donation_type !== undefined) return donation_type || null;
  if (zakat_eligible === undefined) return undefined;
  return zakat_eligible ? 'Both' : 'Regular Donation';
}

function toApi(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    target_amount: num(row.goal_amount),
    raised_amount: num(row.raised_amount),
    zakat_eligible: isZakatEligible(row.donation_type),
    accepts_general: acceptsGeneral(row.donation_type),
    donation_type: row.donation_type,
    status: row.status,
    image_url: row.image_url,
    video_url: row.video_url,
    created_at: row.created_at,
  };
}

// API field names -> NGO columns. Only fields that were given.
function toDb(fields) {
  const out = {};
  if (fields.title !== undefined) out.title = fields.title;
  if (fields.description !== undefined) out.description = fields.description;
  if (fields.category !== undefined) out.category = fields.category;
  if (fields.target_amount !== undefined) out.goal_amount = fields.target_amount;
  if (fields.status !== undefined) out.status = fields.status;
  if (fields.image_url !== undefined) out.image_url = fields.image_url;
  if (fields.video_url !== undefined) out.video_url = fields.video_url;
  const dt = donationTypeFor(fields);
  if (dt !== undefined) out.donation_type = dt;
  return out;
}

async function list() {
  const rows = unwrap(
    await db.from('causes').select(COLUMNS).order('created_at', { ascending: false }),
    'Error fetching causes'
  );
  return rows.map(toApi);
}

async function listActive() {
  const rows = unwrap(
    await db.from('causes').select(COLUMNS).eq('status', 'active'),
    'Error fetching active causes'
  );
  return rows.map(toApi);
}

async function findById(id) {
  if (!/^\d+$/.test(String(id))) return null; // NGO ids are numbers
  const row = unwrap(
    await db.from('causes').select(COLUMNS).eq('id', id).maybeSingle(),
    'Error fetching cause'
  );
  return toApi(row);
}

async function findByIds(ids) {
  if (!ids.length) return [];
  const rows = unwrap(await db.from('causes').select(COLUMNS).in('id', ids), 'Error fetching causes');
  return rows.map(toApi);
}

async function create(fields) {
  const row = unwrap(
    await db.from('causes').insert([toDb(fields)]).select(COLUMNS).single(),
    'Error creating cause'
  );
  return toApi(row);
}

async function update(id, fields) {
  if (!/^\d+$/.test(String(id))) return null;
  const row = unwrap(
    await db
      .from('causes')
      .update({ ...toDb(fields), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(COLUMNS)
      .maybeSingle(),
    'Error updating cause'
  );
  return toApi(row);
}

async function remove(id) {
  if (!/^\d+$/.test(String(id))) return false;
  const row = unwrap(
    await db.from('causes').delete().eq('id', id).select('id').maybeSingle(),
    'Error deleting cause'
  );
  return !!row;
}

// Adds to raised_amount without a database function (we don't change the NGO
// schema): only writes if raised_amount is still what we read, retries if
// another donation got there first.
async function incrementRaised(id, amount) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = unwrap(
      await db.from('causes').select('raised_amount').eq('id', id).maybeSingle(),
      'Error reading raised amount'
    );
    if (!current) return;
    const updated = unwrap(
      await db
        .from('causes')
        .update({ raised_amount: num(current.raised_amount) + amount, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('raised_amount', current.raised_amount)
        .select('id'),
      'Error updating raised amount'
    );
    if (updated.length) return;
  }
  throw new Error(`Could not update raised_amount of cause ${id} after 5 tries`);
}

module.exports = {
  list,
  listActive,
  findById,
  findByIds,
  create,
  update,
  remove,
  incrementRaised,
  isZakatEligible,
  acceptsGeneral,
  CAUSE_DONATION_TYPES,
};
