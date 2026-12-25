// Logins work like the NGO website: passwords live in Supabase Auth.
// users.password_hash only holds a label:
//   "managed_by_supabase_auth"  real account, password checked by Supabase Auth
//   "guest_donor"               donated without an account (no login)
//   "guest_volunteer"           volunteered without an account (no login)
// A bcrypt hash ($2a/$2b/$2y) is also accepted, for test accounts in the dev project.
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const MANAGED = 'managed_by_supabase_auth';
const GUEST_LABELS = ['guest_donor', 'guest_volunteer'];

// A fresh client per call: signing in on the shared client would switch all
// later database calls from the service key to this user's session.
function authClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const isGuest = (hash) => GUEST_LABELS.includes(hash);

async function verifyPassword(email, plain, hash) {
  if (!hash || isGuest(hash)) return false;

  if (/^\$2[aby]\$\d\d\$/.test(hash)) {
    try {
      return await bcrypt.compare(plain, hash.replace(/^\$2y\$/, '$2b$'));
    } catch {
      return false;
    }
  }

  if (hash === MANAGED) {
    const { data, error } = await authClient().auth.signInWithPassword({ email, password: plain });
    return !error && !!data.user;
  }

  console.error('Unknown password_hash label for a user; login refused (see services/passwords.js)');
  return false;
}

// Creates the Supabase Auth account for a new signup. Returns the auth user id.
// Throws { status: 409 } if the email already has an auth account.
async function createAuthAccount(email, plain) {
  const { data, error } = await authClient().auth.admin.createUser({
    email,
    password: plain,
    email_confirm: true, // app signups can log in straight away
  });
  if (error) {
    const err = new Error(
      /already|registered|exists/i.test(error.message) ? 'A user with this email already exists' : 'Could not create the login'
    );
    err.status = /already|registered|exists/i.test(error.message) ? 409 : 500;
    err.cause = error;
    throw err;
  }
  return data.user.id;
}

async function deleteAuthAccount(authUserId) {
  const { error } = await authClient().auth.admin.deleteUser(authUserId);
  if (error) console.error('Could not remove auth account after a failed signup:', error.message);
}

module.exports = { MANAGED, GUEST_LABELS, isGuest, verifyPassword, createAuthAccount, deleteAuthAccount };
