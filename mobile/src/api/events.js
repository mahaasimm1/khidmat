import { apiRequest } from './client';
import { DEMO_MODE } from '../config/demo';
import { demoPeople } from '../config/demoPeople';

// { events: [{ id, title, description, location, event_date, status, max_volunteers, attending_volunteers, requirements: [{ skill, slots }] }] }
export async function listEvents() {
  if (DEMO_MODE) return demoPeople.events();
  return apiRequest('/events');
}

export async function getEvent(id) {
  if (DEMO_MODE) return demoPeople.event(id);
  return apiRequest(`/events/${id}`);
}

// 201 { registration: { id, event_id, donor_id, status: 'registered' } }; 409 if already registered.
export async function applyToEvent(id, notes) {
  if (DEMO_MODE) return demoPeople.apply(id, notes);
  return apiRequest(`/events/${id}/apply`, { method: 'POST', body: notes ? { notes } : {} });
}

// Withdraw from an event (registration becomes "cancelled").
export async function withdrawFromEvent(id) {
  if (DEMO_MODE) return demoPeople.withdraw(id);
  return apiRequest(`/events/${id}/apply`, { method: 'DELETE' });
}
