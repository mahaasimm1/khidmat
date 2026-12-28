// Volunteer matching and input checks (no database needed).
process.env.SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_KEY ||= 'test-key';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rankMatches, slotStatus, isOverCapacity } = require('../src/services/matching');
const { parseProfile, parseRequirements } = require('../src/controllers/volunteers.controller');

const event = {
  location: 'Community Centre, Karachi',
  max_volunteers: 3,
  requirements: [
    { skill: 'medical', slots: 1 },
    { skill: 'logistics', slots: 2 },
  ],
};
const people = [
  { donor_id: 1, name: 'Ayesha', skills: ['medical', 'logistics'], city: 'Lahore' }, // 20
  { donor_id: 2, name: 'Bilal', skills: ['logistics'], city: 'Karachi' }, //           10 + 3 = 13
  { donor_id: 3, name: 'Sana', skills: ['cooking'], city: 'karachi' }, //               3 + 2 (applied) = 5
  { donor_id: 4, name: 'Omar', skills: ['medical'], city: 'Karachi' }, //              confirmed -> left out
  { donor_id: 5, name: 'Zain', skills: [], city: null }, //                             0
];
const registrations = [
  { donor_id: 3, status: 'registered' },
  { donor_id: 4, status: 'confirmed' },
];

test('score = 10 x matched skills + 3 same city + 2 applied, highest first', () => {
  const m = rankMatches({ event, volunteers: people, registrations });
  assert.deepEqual(
    m.map((x) => [x.donor_id, x.score]),
    [
      [1, 20],
      [2, 13],
      [3, 5],
      [5, 0],
    ]
  );
  assert.deepEqual(m[0].matched_skills, ['medical', 'logistics']);
  assert.equal(m[1].city_match, true);
  assert.equal(m[2].registered, true);
});

test('confirmed and attended volunteers are left out of matches', () => {
  const m = rankMatches({ event, volunteers: people, registrations: [...registrations, { donor_id: 1, status: 'attended' }] });
  assert.ok(!m.some((x) => x.donor_id === 4 || x.donor_id === 1));
});

test('cancelled applicants can be matched again but get no applied bonus', () => {
  const m = rankMatches({ event, volunteers: people, registrations: [{ donor_id: 3, status: 'cancelled' }] });
  const sana = m.find((x) => x.donor_id === 3);
  assert.equal(sana.registered, false);
  assert.equal(sana.score, 3);
});

test('equal scores are sorted by name', () => {
  const m = rankMatches({
    event: { location: '', requirements: [] },
    volunteers: [
      { donor_id: 1, name: 'Zara', skills: [] },
      { donor_id: 2, name: 'Ali', skills: [] },
    ],
  });
  assert.deepEqual(m.map((x) => x.name), ['Ali', 'Zara']);
});

test('slot status counts confirmed volunteers per skill', () => {
  const s = slotStatus(event.requirements, [{ skills: ['medical'] }, { skills: ['logistics', 'medical'] }]);
  assert.deepEqual(s, [
    { skill: 'medical', slots: 1, filled: 2, full: true },
    { skill: 'logistics', slots: 2, filled: 1, full: false },
  ]);
});

test('over capacity: all matched-skill slots full, or max_volunteers reached', () => {
  const confirmed = [{ skills: ['medical'] }];
  assert.equal(isOverCapacity({ event, volunteerSkills: ['medical'], confirmed }), true);
  assert.equal(isOverCapacity({ event, volunteerSkills: ['medical', 'logistics'], confirmed }), false);
  assert.equal(isOverCapacity({ event, volunteerSkills: ['cooking'], confirmed }), false);
  const full = [{ skills: [] }, { skills: [] }, { skills: [] }];
  assert.equal(isOverCapacity({ event, volunteerSkills: ['logistics'], confirmed: full }), true);
});

test('profile: only skills from the fixed list, lower-cased, no duplicates', () => {
  assert.deepEqual(parseProfile({ skills: ['Medical', 'medical', 'IT'], availability: ' weekends ', city: 'Karachi' }).profile, {
    skills: ['medical', 'it'],
    availability: 'weekends',
    city: 'Karachi',
  });
  assert.match(parseProfile({ skills: ['juggling'] }).error, /unknown skill/);
  assert.match(parseProfile({}).error, /skills must be a list/);
  assert.equal(parseProfile({ skills: [] }).profile.city, undefined); // city untouched when not sent
});

test('requirements: valid skills, whole slots >= 1, no repeats', () => {
  assert.deepEqual(parseRequirements({ requirements: [{ skill: 'Medical', slots: 2 }, { skill: 'driving' }] }).requirements, [
    { skill: 'medical', slots: 2 },
    { skill: 'driving', slots: 1 },
  ]);
  assert.match(parseRequirements({ requirements: [{ skill: 'medical', slots: 0 }] }).error, /slots/);
  assert.match(parseRequirements({ requirements: [{ skill: 'medical' }, { skill: 'medical' }] }).error, /twice/);
  assert.match(parseRequirements({ requirements: [{ skill: 'x' }] }).error, /unknown skill/);
  assert.match(parseRequirements({}).error, /list/);
});
