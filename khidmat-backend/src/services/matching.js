// Skill-based volunteer matching (no database: easy to test).
//
// score = 10 x (number of the event's required skills the volunteer has)
//       +  3 if the volunteer's city appears in the event location
//       +  2 if they registered (applied) for this event
// Volunteers already confirmed/attended for the event are left out.
// Sorted by score, highest first (ties: by name).

const norm = (s) => String(s || '').trim().toLowerCase();

function cityMatches(city, location) {
  const c = norm(city);
  return c.length > 0 && norm(location).includes(c);
}

// event: { location, requirements: [{ skill, slots }] }
// volunteers: [{ donor_id, name, skills[], city }]
// registrations: [{ donor_id, status }] for this event
function rankMatches({ event, volunteers, registrations = [] }) {
  const required = new Set((event.requirements || []).map((r) => norm(r.skill)));
  const statusByDonor = Object.fromEntries(registrations.map((r) => [r.donor_id, r.status]));

  return volunteers
    .filter((v) => !['confirmed', 'attended'].includes(statusByDonor[v.donor_id]))
    .map((v) => {
      const skills = v.skills || [];
      const matched_skills = skills.filter((s) => required.has(norm(s)));
      const city_match = cityMatches(v.city, event.location);
      const registered = statusByDonor[v.donor_id] === 'registered';
      const score = 10 * matched_skills.length + (city_match ? 3 : 0) + (registered ? 2 : 0);
      return {
        donor_id: v.donor_id,
        user_id: v.user_id ?? null,
        name: v.name,
        email: v.email ?? null,
        phone: v.phone ?? null,
        city: v.city ?? null,
        skills,
        matched_skills,
        city_match,
        registered,
        score,
      };
    })
    .sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
}

// How full each required skill is, counting confirmed/attended volunteers.
// confirmed: [{ skills[] }]
function slotStatus(requirements, confirmed) {
  return (requirements || []).map((r) => {
    const filled = confirmed.filter((v) => (v.skills || []).some((s) => norm(s) === norm(r.skill))).length;
    return { skill: r.skill, slots: r.slots, filled, full: filled >= r.slots };
  });
}

// Assigning is always allowed; this only says whether it goes over capacity:
// the event is at max_volunteers, or every slot for the volunteer's matched
// skills is already full.
function isOverCapacity({ event, volunteerSkills, confirmed }) {
  if (event.max_volunteers && confirmed.length >= event.max_volunteers) return true;
  const mine = new Set((volunteerSkills || []).map(norm));
  const relevant = slotStatus(event.requirements, confirmed).filter((s) => mine.has(norm(s.skill)));
  return relevant.length > 0 && relevant.every((s) => s.full);
}

module.exports = { rankMatches, slotStatus, isOverCapacity, cityMatches };
