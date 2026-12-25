const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Two databases:
//  - core:   the NGO website's database (users, donors, causes, donations, ...).
//            We only insert/update rows in it, the same way the website does.
//  - extras: our own Supabase project, for app_* tables the NGO database has no
//            place for (allocation rules, volunteer skills, push tokens, ...).
// In development both can point at the same test project: leave EXTRA_* unset.

const options = { auth: { persistSession: false } };

const core = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, options);

const extras =
  process.env.EXTRA_SUPABASE_URL && process.env.EXTRA_SUPABASE_SERVICE_KEY
    ? createClient(process.env.EXTRA_SUPABASE_URL, process.env.EXTRA_SUPABASE_SERVICE_KEY, options)
    : core;

module.exports = core; // old code: require('../config/supabaseClient') is the core DB
module.exports.core = core;
module.exports.extras = extras;
