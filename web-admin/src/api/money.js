import { apiRequest } from './client'

// ---- Expenses (NGO "expenses" table) ----
// { expenses, total_spent, raised_amount }
export function listExpenses(causeId) {
  return apiRequest(`/causes/${causeId}/expenses`)
}

// body: { vendor_name, purpose, amount, payment_date?, ntn_number? }
// Returns { expense, donations_used, donations_fully_utilized, unassigned_amount }
export function createExpense(causeId, body) {
  return apiRequest(`/causes/${causeId}/expenses`, { method: 'POST', body })
}

// ---- Allocation rules (our own app_allocation_rules table) ----
export function listRules() {
  return apiRequest('/allocation-rules')
}
export function createRule(rule) {
  return apiRequest('/allocation-rules', { method: 'POST', body: rule })
}
export function updateRule(id, rule) {
  return apiRequest(`/allocation-rules/${id}`, { method: 'PUT', body: rule })
}
export function deleteRule(id) {
  return apiRequest(`/allocation-rules/${id}`, { method: 'DELETE' })
}
