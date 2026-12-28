import { apiRequest } from './client';
import { DEMO_MODE } from '../config/demo';
import { demoPeople } from '../config/demoPeople';

// { notifications: [{ id, title, body, donation_id, event_id, cause_id, read_at, created_at }], unread_count }
export async function listNotifications() {
  if (DEMO_MODE) return demoPeople.notifications();
  return apiRequest('/notifications');
}

export async function markNotificationRead(id) {
  if (DEMO_MODE) return demoPeople.markRead(id);
  return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead() {
  if (DEMO_MODE) return demoPeople.markAllRead();
  return apiRequest('/notifications/read-all', { method: 'PATCH' });
}

export async function savePushToken(token) {
  if (DEMO_MODE) return { ok: true };
  return apiRequest('/notifications/push-token', { method: 'POST', body: { token } });
}
