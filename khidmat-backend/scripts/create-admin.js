// Creates (or upgrades) an admin login the same way the NGO website does:
// Supabase Auth account + users row (role admin, "managed_by_supabase_auth") + admins row.
// Uses SUPABASE_URL / SUPABASE_SERVICE_KEY from .env (your TEST project in development).
//
//   node scripts/create-admin.js admin@test.local 'password' Test Admin
const { core: db } = require('../src/config/supabaseClient');
const { MANAGED, createAuthAccount } = require('../src/services/passwords');

async function main() {
  const [email, password, first = 'Admin', last = '-'] = process.argv.slice(2);
  if (!email || !password) {
    console.log("Usage: node scripts/create-admin.js <email> <password> [first name] [last name]");
    process.exit(1);
  }
  const clean = email.trim().toLowerCase();

  try {
    await createAuthAccount(clean, password);
    console.log('Auth account created');
  } catch (err) {
    if (err.status !== 409) throw err;
    console.log('Auth account already exists (password unchanged)');
  }

  let { data: user } = await db.from('users').select('id').eq('email', clean).maybeSingle();
  if (user) {
    await db.from('users').update({ role: 'admin', password_hash: MANAGED }).eq('id', user.id);
  } else {
    ({ data: user } = await db.from('users').insert([{ email: clean, password_hash: MANAGED, role: 'admin' }]).select('id').single());
  }
  const { data: admin } = await db.from('admins').select('id').eq('user_id', user.id).maybeSingle();
  if (!admin) await db.from('admins').insert([{ user_id: user.id, first_name: first, last_name: last }]);
  console.log(`Admin ready: ${clean} (users.id ${user.id})`);
}

main().catch((e) => {
  console.error(e.cause || e);
  process.exit(1);
});
