// NGO table: donations (donor_id -> donors, cause_id -> causes, both required).
// donation_type: zakat | sadaqah | general.  status: pending | received | utilized.
const { db, unwrap, num, fullName } = require('./_db');

const COLUMNS = 'id, donor_id, cause_id, amount, donation_type, status, notes, donated_at, created_at';
const isId = (id) => /^\d+$/.test(String(id));

function toApi(row) {
  if (!row) return null;
  const out = {
    id: row.id,
    donor_id: row.donor_id,
    cause_id: row.cause_id,
    amount: num(row.amount),
    type: row.donation_type,
    status: row.status,
    notes: row.notes ?? null,
    created_at: row.donated_at || row.created_at,
  };
  if (row.causes !== undefined) out.cause_title = row.causes ? row.causes.title : null;
  if (row.donors !== undefined) {
    out.donor_name = fullName(row.donors);
    out.user_id = row.donors ? row.donors.user_id : null;
  }
  return out;
}

async function create({ donor_id, cause_id, amount, donation_type, status = 'pending', notes = null }) {
  const row = unwrap(
    await db
      .from('donations')
      .insert([{ donor_id, cause_id, amount, donation_type, status, notes }])
      .select(`${COLUMNS}, causes(title)`)
      .single(),
    'Error creating donation'
  );
  return toApi(row);
}

async function findById(id) {
  if (!isId(id)) return null;
  const row = unwrap(
    await db
      .from('donations')
      .select(`${COLUMNS}, causes(title), donors(user_id, first_name, last_name)`)
      .eq('id', id)
      .maybeSingle(),
    'Error fetching donation'
  );
  return toApi(row);
}

async function listByDonor(donorId) {
  const rows = unwrap(
    await db
      .from('donations')
      .select(`${COLUMNS}, causes(title)`)
      .eq('donor_id', donorId)
      .order('donated_at', { ascending: false }),
    'Error fetching donations'
  );
  return rows.map(toApi);
}

async function listByCause(causeId) {
  if (!isId(causeId)) return [];
  const rows = unwrap(
    await db
      .from('donations')
      .select(`${COLUMNS}, donors(user_id, first_name, last_name)`)
      .eq('cause_id', causeId)
      .order('donated_at', { ascending: false }),
    'Error fetching donations for cause'
  );
  return rows.map(toApi);
}

async function listAll() {
  const rows = unwrap(
    await db
      .from('donations')
      .select(`${COLUMNS}, causes(title), donors(user_id, first_name, last_name)`)
      .order('donated_at', { ascending: false }),
    'Error fetching donations'
  );
  return rows.map(toApi);
}

async function setStatus(id, status) {
  const row = unwrap(
    await db
      .from('donations')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select(`${COLUMNS}, causes(title), donors(user_id, first_name, last_name)`)
      .maybeSingle(),
    'Error updating donation status'
  );
  return toApi(row);
}

// Received donations to a cause that still have money left to spend,
// oldest first, with how much of each is already used.
async function listSpendable(causeId) {
  const rows = unwrap(
    await db
      .from('donations')
      .select('id, donor_id, amount, donated_at, donation_utilizations(utilized_amount)')
      .eq('cause_id', causeId)
      .eq('status', 'received')
      .order('donated_at', { ascending: true }),
    'Error fetching donations for cause'
  );
  return rows
    .map((r) => {
      const used = (r.donation_utilizations || []).reduce((s, u) => s + num(u.utilized_amount), 0);
      return { id: r.id, donor_id: r.donor_id, amount: num(r.amount), used, left: num(r.amount) - used };
    })
    .filter((d) => d.left > 0.001);
}

module.exports = { create, findById, listByDonor, listByCause, listAll, setStatus, listSpendable };
