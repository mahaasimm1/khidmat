// TEST DATA for the people side: volunteers with skills, skill requirements on
// the dev_seed events, and a few applications. Safe to re-run.
// Run it against your TEST project only, never the NGO's live database:
//
//   node scripts/seed-people.js --yes
//
// Creates donors volunteer1..4@test.local (password: volunteer123), like an app signup.
const { core: db, extras } = require('../src/config/supabaseClient');
const { createAuthAccount, MANAGED } = require('../src/services/passwords');
const users = require('../src/repositories/users.repository');

const PASSWORD = 'volunteer123';
const VOLUNTEERS = [
  { name: 'Ayesha Siddiqui', city: 'Karachi', skills: ['medical', 'general'], availability: 'Weekends' },
  { name: 'Bilal Ahmed', city: 'Karachi', skills: ['logistics', 'driving'], availability: 'Evenings and weekends' },
  { name: 'Sana Khan', city: 'Lahore', skills: ['cooking', 'logistics'], availability: 'Any day' },
  { name: 'Omar Farooq', city: 'Karachi', skills: ['it', 'photography', 'fundraising'], availability: 'Saturdays' },
];
// Requirements per dev_seed event title.
const REQUIREMENTS = {
  'Ramadan Food Drive': [
    { skill: 'logistics', slots: 4 },
    { skill: 'driving', slots: 2 },
  ],
  'Iftar for 500': [
    { skill: 'cooking', slots: 5 },
    { skill: 'general', slots: 10 },
    { skill: 'medical', slots: 1 },
  ],
};

async function ensureDonor(v, i) {
  const email = `volunteer${i + 1}@test.local`;
  try {
    await createAuthAccount(email, PASSWORD);
  } catch (err) {
    if (err.status !== 409) throw err;
  }
  const existing = await users.findByEmail(email);
  const user = existing ? await users.findById(existing.id) : await users.createDonor({ name: v.name, email, password_hash: MANAGED, city: v.city });
  if (!user.donor_id) throw new Error(`${email} exists but has no donor profile`);
  return { ...v, email, donor_id: user.donor_id };
}

async function main() {
  if (!process.argv.includes('--yes')) {
    console.log(`This writes test data to ${process.env.SUPABASE_URL}.\nOnly run it on your TEST project. Re-run with --yes to continue.`);
    process.exit(1);
  }

  const people = [];
  for (const [i, v] of VOLUNTEERS.entries()) people.push(await ensureDonor(v, i));

  const { error: pErr } = await extras.from('app_volunteer_profiles').upsert(
    people.map((p) => ({ donor_id: p.donor_id, skills: p.skills, availability: p.availability })),
    { onConflict: 'donor_id' }
  );
  if (pErr) throw pErr;
  console.log(`Volunteers: ${people.map((p) => p.email).join(', ')} (password ${PASSWORD})`);

  const { data: events, error: eErr } = await db.from('events').select('id, title').in('title', Object.keys(REQUIREMENTS));
  if (eErr) throw eErr;
  for (const ev of events) {
    await extras.from('app_event_requirements').delete().eq('event_id', ev.id);
    const { error } = await extras
      .from('app_event_requirements')
      .insert(REQUIREMENTS[ev.title].map((r) => ({ event_id: ev.id, ...r })));
    if (error) throw error;
    console.log(`Requirements set for "${ev.title}"`);
  }

  // Ayesha and Sana apply to the first event (ignored if they already did).
  const first = events.find((e) => e.title === 'Ramadan Food Drive');
  if (first) {
    for (const p of [people[0], people[2]]) {
      const { error } = await db
        .from('volunteer_registrations')
        .upsert([{ donor_id: p.donor_id, event_id: first.id, status: 'registered' }], {
          onConflict: 'donor_id,event_id',
          ignoreDuplicates: true,
        });
      if (error) throw error;
    }
    console.log(`Applications added to "${first.title}"`);
  }
  if (!events.length) console.log('No dev_seed events found: run migrations/dev_seed.sql first.');
  console.log('Done.');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
