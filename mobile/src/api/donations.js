import { apiRequest } from './client';
import { addDemoDonation, DEMO_MODE, getDemoDonations, previewDemoDonation } from '../config/demo';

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
