import { apiRequest } from './client'

// Same fixed list as the backend and the mobile app.
export const SKILLS = ['medical', 'logistics', 'teaching', 'cooking', 'driving', 'fundraising', 'it', 'photography', 'general']

// { volunteers: [{ donor_id, user_id, name, email, phone, skills[], availability, city }] }
export function listVolunteers() {
  return apiRequest('/volunteers')
}

// { matches: [{ donor_id, name, skills[], matched_skills[], city_match, registered, score }],
//   requirements: [{ skill, slots, filled, full }], confirmed_count, max_volunteers }
export function getMatches(eventId) {
  return apiRequest(`/events/${eventId}/matches`)
}

// { registrations: [{ id, donor_id, name, email, phone, skills[], status, notes, registered_at }] }
export function getRegistrations(eventId) {
  return apiRequest(`/events/${eventId}/registrations`)
}

// { registration, over_capacity }
export function assignVolunteer(eventId, donorId) {
  return apiRequest(`/events/${eventId}/assign`, { method: 'POST', body: { donor_id: donorId } })
}

export function updateRegistration(eventId, regId, status) {
  return apiRequest(`/events/${eventId}/registrations/${regId}`, { method: 'PATCH', body: { status } })
}

// requirements: [{ skill, slots }]
export function setRequirements(eventId, requirements) {
  return apiRequest(`/events/${eventId}/requirements`, { method: 'PUT', body: { requirements } })
}

// { sent, events: [{ event_id, title, event_date, sent, skipped }] }
export function sendEventReminders() {
  return apiRequest('/jobs/event-reminders', { method: 'POST' })
}
