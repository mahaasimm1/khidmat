import { apiRequest } from './client'

// GET /donations — admin-only, returns donor_name + cause_title per API_CONTRACT.md
export function listAllDonations() {
  return apiRequest('/donations')
}

export function listDonationsForCause(causeId) {
  return apiRequest(`/donations/cause/${causeId}`)
}

// Admin confirms the money arrived: pending -> received (adds to the cause's raised amount).
export function markReceived(id) {
  return apiRequest(`/donations/${id}/status`, { method: 'PATCH', body: { status: 'received' } })
}

// Creates this month's pending donation for every monthly donation that is due.
// Returns { processed, failed: [{ id, error }] }
export function runRecurring() {
  return apiRequest('/jobs/run-recurring', { method: 'POST' })
}
