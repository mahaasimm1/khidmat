import { apiRequest } from './client';
import { DEMO_MODE } from '../config/demo';
import { demoPeople } from '../config/demoPeople';

// { profile: { donor_id, skills[], availability, city } | null }
export async function getMyVolunteerProfile() {
  if (DEMO_MODE) return demoPeople.profile();
  return apiRequest('/volunteers/me');
}

// body: { skills: string[], availability?: string, city?: string }
export async function saveMyVolunteerProfile(profile) {
  if (DEMO_MODE) return demoPeople.saveProfile(profile);
  return apiRequest('/volunteers/me', { method: 'PUT', body: profile });
}

// { assignments: [{ registration_id, event_id, title, location, event_date, status }] }
export async function listMyAssignments() {
  if (DEMO_MODE) return demoPeople.assignments();
  return apiRequest('/volunteers/me/assignments');
}
