import { apiRequest } from './client'

// { totals, by_type, causes, monthly, recurring } — see khidmat-backend/src/services/stats.js
export function getStats() {
  return apiRequest('/stats')
}
