import { apiRequest } from './client';
import {
  addDemoDonation,
  cancelDemoRecurring,
  DEMO_MODE,
  getDemoDonations,
  getDemoRecurring,
  getDemoTracking,
  previewDemoDonation,
} from '../config/demo';

// payload: { cause_id?: number, amount: number, type: 'general'|'zakat'|'sadaqah', recurring?: boolean }
// No cause_id = "where most needed" (split by the NGO's allocation rules).
export async function createDonation(payload) {
  if (DEMO_MODE) return addDemoDonation(payload);

  return apiRequest('/donations', {
    method: 'POST',
    body: payload,
  });
}

// Same payload as createDonation; returns { allocations } without saving anything.
export async function previewDonation(payload) {
  if (DEMO_MODE) return previewDemoDonation(payload);

  return apiRequest('/donations/preview', {
    method: 'POST',
    body: payload,
  });
}

export async function listMyDonations() {
  if (DEMO_MODE) return getDemoDonations();

  return apiRequest('/donations/me');
}

// { donation, utilizations, summary: { amount, utilized, remaining, percent_utilized }, steps }
export async function getDonationTracking(id) {
  if (DEMO_MODE) return getDemoTracking(id);

  return apiRequest(`/donations/${id}/tracking`);
}

// { recurring: [{ id, cause_title, amount, type, interval, next_charge_date, active }] }
export async function listMyRecurring() {
  if (DEMO_MODE) return { recurring: getDemoRecurring() };

  return apiRequest('/donations/recurring/me');
}

export async function cancelRecurring(id) {
  if (DEMO_MODE) return cancelDemoRecurring(id);

  return apiRequest(`/donations/recurring/${id}`, { method: 'DELETE' });
}
