// NGO tables: users (login) + donors / admins (profile, 1-to-1 by user_id).
// Our API user = { id: users.id, name, email, role, phone, city, donor_id, admin_id }.
const { db, unwrap, DbError, fullName, splitName } = require('./_db');

const PROFILE = 'donors(id, first_name, last_name, phone, city), admins(id, first_name, last_name, phone)';

// PostgREST returns a 1-to-1 embed as an object, older versions as an array.
const one = (v) => (Array.isArray(v) ? v[0] || null : v || null);

// Escape % and _ so an email can be matched case-insensitively with ilike.
const emailPattern = (email) => String(email).trim().replace(/[\\%_]/g, (c) => `\\${c}`);

function toApi(row) {
  if (!row) return null;
  const donor = one(row.donors);
  const admin = one(row.admins);
  const profile = row.role === 'admin' ? admin || donor : donor || admin;
  return {
    id: row.id,
    name: fullName(profile) || row.email,
    email: row.email,
    role: row.role,
    phone: profile ? profile.phone ?? null : null,
    city: donor ? donor.city ?? null : null,
    donor_id: donor ? donor.id : null,
    admin_id: admin ? admin.id : null,
    created_at: null, // the NGO users table has no created_at
  };
}

// { id, password_hash } or null. password_hash is the NGO's label
// (managed_by_supabase_auth / guest_donor / guest_volunteer), see services/passwords.js.
async function findByEmail(email) {
  return unwrap(
    await db.from('users').select('id, password_hash').ilike('email', emailPattern(email)).maybeSingle(),
    'Error checking existing user'
  );
}

// Includes password_hash: only for login. Never return this to a client.
async function findByEmailWithPassword(email) {
  const row = unwrap(
    await db
      .from('users')
      .select(`id, email, role, password_hash, ${PROFILE}`)
      .ilike('email', emailPattern(email))
      .maybeSingle(),
    'Error looking up user'
  );
  if (!row) return null;
  return { ...toApi(row), password_hash: row.password_hash };
}

async function findById(id) {
  const row = unwrap(
    await db.from('users').select(`id, email, role, ${PROFILE}`).eq('id', id).maybeSingle(),
    'Error fetching user'
  );
  return toApi(row);
}

// Creates users + donors rows (what a registered donor looks like on the website).
// password_hash is the label "managed_by_supabase_auth" (the password itself lives in Supabase Auth).
async function createDonor({ name, email, password_hash, phone, city }) {
  const cleanEmail = String(email).trim().toLowerCase();
  const user = unwrap(
    await db
      .from('users')
      .insert([{ email: cleanEmail, password_hash, role: 'donor' }])
      .select('id')
      .single(),
    'Error creating user'
  );

  const { error } = await db.from('donors').insert([
    {
      user_id: user.id,
      ...splitName(name),
      phone: phone || null,
      email: cleanEmail,
      city: city || null,
      type_donor: 'registered',
    },
  ]);
  if (error) {
    // Don't leave a login without a donor profile behind.
    await db.from('users').delete().eq('id', user.id);
    throw new DbError('Error creating donor profile', error);
  }
  return findById(user.id);
}

async function donorIdForUser(userId) {
  const row = unwrap(
    await db.from('donors').select('id').eq('user_id', userId).maybeSingle(),
    'Error fetching donor'
  );
  return row ? row.id : null;
}

async function adminIdForUser(userId) {
  const row = unwrap(
    await db.from('admins').select('id').eq('user_id', userId).maybeSingle(),
    'Error fetching admin'
  );
  return row ? row.id : null;
}

// donors.id -> users.id (for notifications and push, which are per login).
async function userIdsForDonors(donorIds) {
  if (!donorIds.length) return {};
  const rows = unwrap(
    await db.from('donors').select('id, user_id').in('id', donorIds),
    'Error fetching donors'
  );
  return Object.fromEntries(rows.map((r) => [r.id, r.user_id]));
}

module.exports = {
  findByEmail,
  findByEmailWithPassword,
  findById,
  createDonor,
  donorIdForUser,
  adminIdForUser,
  userIdsForDonors,
};
